import { randomBytes } from 'node:crypto';
import { getRepository } from '../db/index.js';
import type { GroupCartRecord } from '../db/types.js';
import { addToCart } from './cartService.js';
import { searchRestaurants } from './catalogService.js';
import { AppError } from './errors.js';
import { assertRestaurantOpen, checkDishSafety } from './safety.js';

/**
 * Order memory: finds the user's most frequently ordered safe meal ("Your usual?")
 */
export async function getUserUsual(userId: string): Promise<{
  hasUsual: boolean;
  label?: string;
  restaurantId?: string;
  restaurantName?: string;
  items?: Array<{ dishId: string; dishName: string; quantity: number; unitPrice: number }>;
  orderCount?: number;
}> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const orders = await repo.listOrdersByUser(userId);
  const valid = orders.filter((o) => o.status !== 'CANCELLED');
  if (valid.length === 0) return { hasUsual: false };

  const counts = new Map<string, { count: number; order: (typeof valid)[number] }>();
  for (const o of valid) {
    const key = `${o.restaurantId}:${o.items.map((i) => `${i.dishId}x${i.quantity}`).sort().join(',')}`;
    const prev = counts.get(key);
    counts.set(key, { count: (prev?.count ?? 0) + 1, order: o });
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return {
    hasUsual: true,
    label: best.order.items.map((i) => `${i.quantity}x ${i.dishName}`).join(', '),
    restaurantId: best.order.restaurantId,
    restaurantName: best.order.restaurantName,
    items: best.order.items.map((i) => ({
      dishId: i.dishId,
      dishName: i.dishName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    orderCount: best.count,
  };
}

/**
 * Time-of-day cuisine & dish suggestions grounded in the real catalog.
 */
export async function getTimeOfDaySuggestions(userId: string, hourOverride?: number) {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);

  const hour = hourOverride ?? new Date().getHours();
  let slot: 'morning' | 'lunch' | 'snack' | 'dinner' | 'late_night';
  let heading: string;
  let cuisines: string[];

  if (hour >= 6 && hour < 11) {
    slot = 'morning';
    heading = 'Breakfast picks for your morning';
    cuisines = ['South Indian', 'Healthy'];
  } else if (hour >= 11 && hour < 16) {
    slot = 'lunch';
    heading = 'Quick lunch favourites';
    cuisines = ['North Indian', 'Biryani', 'Healthy'];
  } else if (hour >= 16 && hour < 19) {
    slot = 'snack';
    heading = 'Evening chai-time bites';
    cuisines = ['Street Food', 'Desserts', 'South Indian'];
  } else if (hour >= 19 && hour < 23) {
    slot = 'dinner';
    heading = 'Hearty dinner recommendations';
    cuisines = ['North Indian', 'Biryani', 'Chinese', 'Seafood'];
  } else {
    slot = 'late_night';
    heading = 'Late-night cravings';
    cuisines = ['Biryani', 'Chinese', 'Desserts'];
  }

  const restaurants = [];
  for (const c of cuisines) {
    const res = await searchRestaurants(user, { cuisine: c, onlyOpen: true, maxPrice: user.defaultBudget, limit: 2 });
    restaurants.push(...res.restaurants);
  }

  return { slot, heading, cuisines, suggestions: restaurants.slice(0, 6) };
}

/**
 * Shareable Group Carts
 */
export async function createGroupCart(userId: string, title?: string): Promise<GroupCartRecord> {
  const repo = getRepository();
  const shareCode = randomBytes(4).toString('hex').toUpperCase();
  return repo.createGroupCart({
    ownerId: userId,
    title: title?.trim() || 'Group Feast',
    shareCode,
  });
}

export async function getGroupCart(shareCode: string): Promise<GroupCartRecord> {
  const gc = await getRepository().getGroupCartByCode(shareCode.trim().toUpperCase());
  if (!gc) throw new AppError('NOT_FOUND', `Group cart "${shareCode}" not found.`, 404);
  return gc;
}

export async function addItemToGroupCart(input: {
  shareCode: string;
  dishId: string;
  addedByName: string;
  quantity?: number;
}): Promise<GroupCartRecord> {
  const repo = getRepository();
  const gc = await repo.getGroupCartByCode(input.shareCode.trim().toUpperCase());
  if (!gc) throw new AppError('NOT_FOUND', `Group cart "${input.shareCode}" not found.`, 404);
  const dish = await repo.getDishById(input.dishId);
  if (!dish) throw new AppError('NOT_FOUND', `Dish "${input.dishId}" not found.`, 404);
  const restaurant = await repo.getRestaurantById(dish.restaurant_id);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404);
  assertRestaurantOpen(restaurant);

  const owner = await repo.findUserById(gc.ownerId);
  if (owner) {
    const safety = checkDishSafety(owner, dish);
    if (!safety.safe) {
      throw new AppError(
        'GROUP_CART_SAFETY_WARNING',
        safety.violations.map((v) => v.reason).join(' '),
        422
      );
    }
  }

  return repo.addGroupCartItem({
    groupCartId: gc.id,
    restaurantId: restaurant.id,
    dishId: dish.id,
    addedByName: input.addedByName.trim() || 'Guest',
    quantity: Math.max(1, Math.min(20, input.quantity ?? 1)),
  });
}

export async function mergeGroupCartIntoUserCart(userId: string, shareCode: string) {
  const gc = await getGroupCart(shareCode);
  let lastSummary = null;
  for (const item of gc.items) {
    lastSummary = await addToCart(userId, { dishId: item.dishId, quantity: item.quantity });
  }
  return lastSummary;
}
