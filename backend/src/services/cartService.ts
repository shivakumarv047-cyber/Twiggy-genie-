import { config } from '../config.js';
import { getRepository } from '../db/index.js';
import type { CartRecord, RestaurantRecord, UserRecord } from '../db/types.js';
import { calculateEtaMinutes, getUserCoords } from './eta.js';
import { AppError } from './errors.js';
import { assertDishSafe, assertRestaurantOpen, computeCartHash } from './safety.js';

export interface CartSummary {
  cart_id: string;
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  version: number;
  cart_hash: string;
  items: Array<{
    dish_id: string;
    name: string;
    veg_type: string;
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    unit_price: number;
    quantity: number;
    line_total: number;
    prep_minutes: number;
  }>;
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  estimated_eta_minutes: number | null;
  requires_second_confirmation: boolean;
}

export function computeDeliveryFee(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return subtotal >= config.freeDeliveryAbove ? 0 : config.deliveryFeeFlat;
}

export async function summarizeCart(
  user: Pick<UserRecord, 'id' | 'city' | 'lat' | 'lng'>,
  cart: CartRecord
): Promise<CartSummary> {
  const repo = getRepository();
  let restaurant: RestaurantRecord | null = null;
  if (cart.restaurantId) {
    restaurant = await repo.getRestaurantById(cart.restaurantId);
  }

  const items = cart.items.map((item) => ({
    dish_id: item.dishId,
    name: item.dish.name,
    veg_type: item.dish.veg_type,
    jain_friendly: item.dish.jain_friendly,
    spice_level: item.dish.spice_level,
    allergens: item.dish.allergens,
    unit_price: item.dish.price,
    quantity: item.quantity,
    line_total: item.dish.price * item.quantity,
    prep_minutes: item.dish.prep_minutes,
  }));

  const subtotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const deliveryFee = computeDeliveryFee(subtotal);
  const totalAmount = subtotal + deliveryFee;
  const maxPrep = items.length > 0 ? Math.max(...items.map((i) => i.prep_minutes)) : 0;
  const etaMinutes =
    restaurant && items.length > 0
      ? calculateEtaMinutes(maxPrep, restaurant, getUserCoords(user)).etaMinutes
      : null;

  return {
    cart_id: cart.id,
    user_id: user.id,
    restaurant_id: restaurant?.id ?? null,
    restaurant_name: restaurant?.name ?? null,
    restaurant_is_open: restaurant?.is_open ?? null,
    version: cart.version,
    cart_hash: computeCartHash(cart),
    items,
    item_count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    delivery_fee: deliveryFee,
    total_amount: totalAmount,
    estimated_eta_minutes: etaMinutes,
    requires_second_confirmation: totalAmount > config.highValueThreshold,
  };
}

export async function viewCart(userId: string): Promise<CartSummary> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const cart = await repo.getOrCreateCart(userId);
  return summarizeCart(user, cart);
}

export async function addToCart(
  userId: string,
  input: { dishId: string; quantity?: number; replaceIfDifferentRestaurant?: boolean }
): Promise<CartSummary> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);

  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new AppError('VALIDATION_ERROR', 'Quantity must be an integer between 1 and 50.', 400);
  }

  const dish = await repo.getDishById(input.dishId);
  if (!dish) {
    throw new AppError('NOT_FOUND', `Dish "${input.dishId}" was not found.`, 404);
  }

  const restaurant = await repo.getRestaurantById(dish.restaurant_id);
  if (!restaurant) {
    throw new AppError('NOT_FOUND', `Restaurant "${dish.restaurant_id}" was not found.`, 404);
  }

  // Enforce restaurant open check
  assertRestaurantOpen(restaurant);

  // Enforce diet & allergen safety rules in code
  assertDishSafe(user, dish);

  const currentCart = await repo.getOrCreateCart(userId);
  if (
    currentCart.restaurantId &&
    currentCart.restaurantId !== restaurant.id &&
    currentCart.items.length > 0 &&
    input.replaceIfDifferentRestaurant === false
  ) {
    throw new AppError(
      'DIFFERENT_RESTAURANT',
      `Your cart currently has items from another restaurant (${currentCart.restaurantId}). Clear it first or allow replacing.`,
      409
    );
  }

  const existing = currentCart.items.find((i) => i.dishId === dish.id);
  const nextQty = existing ? existing.quantity + quantity : quantity;
  if (nextQty > 50) {
    throw new AppError('VALIDATION_ERROR', 'Maximum quantity per dish is 50.', 400);
  }

  const updated = await repo.setCartItem(userId, restaurant.id, dish.id, nextQty);
  return summarizeCart(user, updated);
}

export async function updateCartItemQuantity(
  userId: string,
  dishId: string,
  quantity: number
): Promise<CartSummary> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);

  if (quantity <= 0) {
    const updated = await repo.removeCartItem(userId, dishId);
    return summarizeCart(user, updated);
  }
  if (!Number.isInteger(quantity) || quantity > 50) {
    throw new AppError('VALIDATION_ERROR', 'Quantity must be an integer between 0 and 50.', 400);
  }

  const dish = await repo.getDishById(dishId);
  if (!dish) throw new AppError('NOT_FOUND', `Dish "${dishId}" was not found.`, 404);
  const restaurant = await repo.getRestaurantById(dish.restaurant_id);
  if (!restaurant) throw new AppError('NOT_FOUND', `Restaurant "${dish.restaurant_id}" was not found.`, 404);

  assertRestaurantOpen(restaurant);
  assertDishSafe(user, dish);

  const updated = await repo.setCartItem(userId, restaurant.id, dishId, quantity);
  return summarizeCart(user, updated);
}

export async function removeFromCart(userId: string, dishId: string): Promise<CartSummary> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const updated = await repo.removeCartItem(userId, dishId);
  return summarizeCart(user, updated);
}

export async function clearCart(userId: string): Promise<CartSummary> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const updated = await repo.clearCart(userId);
  return summarizeCart(user, updated);
}
