import { config } from '../config.js';
import { getRepository } from '../db/index.js';
import type { OrderRecord } from '../db/types.js';
import { orderSimulator } from '../simulator/orderSimulator.js';
import { summarizeCart, type CartSummary } from './cartService.js';
import { AppError } from './errors.js';
import { assertDishSafe, assertRestaurantOpen, computeCartHash } from './safety.js';

export interface PreviewOrderResult {
  confirmation_id: string;
  expires_at: string;
  cart_hash: string;
  requires_second_confirmation: boolean;
  high_value_threshold: number;
  approval_url: string;
  approval_instructions: string;
  summary: CartSummary;
  delivery_address: string;
  delivery_city: string;
  message: string;
}

export interface ConfirmationDetailsResult {
  confirmation_id: string;
  expires_at: string;
  used_at: string | null;
  requires_second_confirmation: boolean;
  first_confirmed: boolean;
  second_confirmed: boolean;
  ready_to_place: boolean;
  total_amount: number;
  high_value_threshold: number;
  summary: CartSummary;
  delivery_address: string;
  delivery_city: string;
}

export async function previewOrder(userId: string): Promise<PreviewOrderResult> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);

  const cart = await repo.getOrCreateCart(userId);
  if (cart.items.length === 0 || !cart.restaurantId) {
    throw new AppError('EMPTY_CART', 'Your cart is empty. Add at least one dish before previewing.', 400);
  }

  const restaurant = await repo.getRestaurantById(cart.restaurantId);
  if (!restaurant) {
    throw new AppError('NOT_FOUND', 'Restaurant in cart was not found.', 404);
  }

  // Re-verify open status at preview time
  assertRestaurantOpen(restaurant);

  // Re-verify every dish against user's current diet & allergens at preview time
  for (const item of cart.items) {
    const freshDish = await repo.getDishById(item.dishId);
    if (!freshDish) throw new AppError('NOT_FOUND', `Dish "${item.dishId}" no longer exists.`, 404);
    assertDishSafe(user, freshDish);
  }

  const summary = await summarizeCart(user, cart);
  const cartHash = computeCartHash(cart);
  const requiresSecondConfirm = summary.total_amount > config.highValueThreshold;
  const expiresAt = new Date(Date.now() + config.previewTtlSeconds * 1000);

  const confirmation = await repo.createConfirmation({
    userId,
    cartHash,
    restaurantId: restaurant.id,
    totalAmount: summary.total_amount,
    requiresSecondConfirm,
    expiresAt,
  });

  const approvalUrl = `${config.frontendPublicUrl}/approve/${confirmation.id}`;
  const message = requiresSecondConfirm
    ? `Order total is ₹${summary.total_amount} (above ₹${config.highValueThreshold}). Two separate user confirmations are required before placing. Approve in the Twiggy web app at ${approvalUrl} (or complete two separate POST /api/orders/confirm-step calls with the user token).`
    : `Ready to place your order of ₹${summary.total_amount} from ${restaurant.name}. Please confirm to place.`;

  const approvalInstructions = requiresSecondConfirm
    ? `This order exceeds ₹${config.highValueThreshold}. An assistant cannot self-approve by passing a flag. The user must complete Step 1 and Step 2 confirmations via ${approvalUrl} or two separate calls to POST /api/orders/confirm-step before place_order will succeed.`
    : `Ask the user to confirm before placing. In external MCP flows, confirm via ${approvalUrl} or POST /api/orders/confirm-step.`;

  return {
    confirmation_id: confirmation.id,
    expires_at: confirmation.expiresAt.toISOString(),
    cart_hash: cartHash,
    requires_second_confirmation: requiresSecondConfirm,
    high_value_threshold: config.highValueThreshold,
    approval_url: approvalUrl,
    approval_instructions: approvalInstructions,
    summary,
    delivery_address: user.address || `${user.city} Central`,
    delivery_city: user.city,
    message,
  };
}

export async function getConfirmationDetails(
  userId: string,
  confirmationId: string
): Promise<ConfirmationDetailsResult> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const conf = await repo.getConfirmationById(confirmationId);
  if (!conf || conf.userId !== userId) {
    throw new AppError('CONFIRMATION_INVALID', 'Confirmation ID is invalid or does not belong to you.', 404);
  }
  const cart = await repo.getOrCreateCart(userId);
  const summary = await summarizeCart(user, cart);
  const readyToPlace = conf.requiresSecondConfirm
    ? Boolean(conf.firstConfirmedAt && conf.secondConfirmSatisfied)
    : Boolean(conf.firstConfirmedAt);

  return {
    confirmation_id: conf.id,
    expires_at: conf.expiresAt.toISOString(),
    used_at: conf.usedAt ? conf.usedAt.toISOString() : null,
    requires_second_confirmation: conf.requiresSecondConfirm,
    first_confirmed: Boolean(conf.firstConfirmedAt),
    second_confirmed: conf.secondConfirmSatisfied,
    ready_to_place: readyToPlace,
    total_amount: conf.totalAmount,
    high_value_threshold: config.highValueThreshold,
    summary,
    delivery_address: user.address || `${user.city} Central`,
    delivery_city: user.city,
  };
}

/**
 * Records explicit confirmation steps on a preview token.
 * For totals > ₹2,000, the first confirmation only satisfies step 1 and returns
 * status "AWAITING_SECOND_CONFIRMATION". A second explicit call satisfies step 2.
 */
export async function acknowledgeConfirmation(
  userId: string,
  confirmationId: string
): Promise<{
  confirmation_id: string;
  status: 'READY_TO_PLACE' | 'AWAITING_SECOND_CONFIRMATION';
  requires_second_confirmation: boolean;
  second_confirm_satisfied: boolean;
}> {
  const repo = getRepository();
  const conf = await repo.getConfirmationById(confirmationId);
  if (!conf || conf.userId !== userId) {
    throw new AppError('CONFIRMATION_INVALID', 'Confirmation ID is invalid or does not belong to you.', 400);
  }
  if (conf.usedAt) {
    throw new AppError('CONFIRMATION_USED', 'Confirmation ID has already been used.', 409);
  }
  if (conf.expiresAt.getTime() < Date.now()) {
    throw new AppError('CONFIRMATION_EXPIRED', 'Confirmation ID has expired. Please preview your order again.', 409);
  }

  if (!conf.requiresSecondConfirm) {
    await repo.updateConfirmation(conf.id, { firstConfirmedAt: conf.firstConfirmedAt ?? new Date() });
    return {
      confirmation_id: conf.id,
      status: 'READY_TO_PLACE',
      requires_second_confirmation: false,
      second_confirm_satisfied: false,
    };
  }

  if (!conf.firstConfirmedAt) {
    await repo.updateConfirmation(conf.id, { firstConfirmedAt: new Date() });
    return {
      confirmation_id: conf.id,
      status: 'AWAITING_SECOND_CONFIRMATION',
      requires_second_confirmation: true,
      second_confirm_satisfied: false,
    };
  }

  await repo.updateConfirmation(conf.id, { secondConfirmSatisfied: true });
  return {
    confirmation_id: conf.id,
    status: 'READY_TO_PLACE',
    requires_second_confirmation: true,
    second_confirm_satisfied: true,
  };
}

export async function placeOrder(
  userId: string,
  input: {
    confirmationId: string;
  }
): Promise<OrderRecord> {
  const repo = getRepository();
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);

  if (!input.confirmationId || !input.confirmationId.trim()) {
    throw new AppError(
      'CONFIRMATION_INVALID',
      'A valid confirmation_id from preview_order is required to place an order.',
      400
    );
  }

  const conf = await repo.getConfirmationById(input.confirmationId.trim());
  if (!conf || conf.userId !== userId) {
    throw new AppError(
      'CONFIRMATION_INVALID',
      'Confirmation ID is invalid or does not belong to this user.',
      403
    );
  }
  if (conf.usedAt) {
    throw new AppError(
      'CONFIRMATION_USED',
      'This confirmation ID has already been used. Run preview_order again.',
      409
    );
  }
  if (conf.expiresAt.getTime() < Date.now()) {
    throw new AppError(
      'CONFIRMATION_EXPIRED',
      'This confirmation ID has expired. Run preview_order again.',
      409
    );
  }

  const cart = await repo.getOrCreateCart(userId);
  if (cart.items.length === 0 || !cart.restaurantId) {
    throw new AppError('EMPTY_CART', 'Your cart is empty.', 400);
  }

  const currentHash = computeCartHash(cart);
  if (currentHash !== conf.cartHash) {
    throw new AppError(
      'CART_CHANGED',
      'Your cart has changed since preview_order was called. Please preview your order again.',
      409
    );
  }

  const restaurant = await repo.getRestaurantById(cart.restaurantId);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404);

  // Re-verify open status at place time
  assertRestaurantOpen(restaurant);

  // Re-verify every dish against user's diet and allergens at place time
  for (const item of cart.items) {
    const freshDish = await repo.getDishById(item.dishId);
    if (!freshDish) throw new AppError('NOT_FOUND', `Dish "${item.dishId}" no longer exists.`, 404);
    assertDishSafe(user, freshDish);
  }

  const summary = await summarizeCart(user, cart);

  // High-value (> ₹2,000) safety gate enforced strictly in the service layer.
  // Callers and external MCP models CANNOT bypass this by passing a boolean flag:
  // two separate server-verified confirmation steps must have been recorded first.
  if (summary.total_amount > config.highValueThreshold || conf.requiresSecondConfirm) {
    if (!conf.firstConfirmedAt || !conf.secondConfirmSatisfied) {
      const stepNeeded = !conf.firstConfirmedAt ? 1 : 2;
      throw new AppError(
        'SECOND_CONFIRM_REQUIRED',
        `This order total (₹${summary.total_amount}) exceeds ₹${config.highValueThreshold}. Two separate user confirmations are required before placing (next required: step ${stepNeeded} of 2 via ${config.frontendPublicUrl}/approve/${conf.id} or POST /api/orders/confirm-step).`,
        409,
        {
          total_amount: summary.total_amount,
          high_value_threshold: config.highValueThreshold,
          confirmation_id: conf.id,
          first_confirmed: Boolean(conf.firstConfirmedAt),
          second_confirmed: conf.secondConfirmSatisfied,
          approval_url: `${config.frontendPublicUrl}/approve/${conf.id}`,
        }
      );
    }
  }

  // Mark confirmation as single-use consumed
  await repo.updateConfirmation(conf.id, { usedAt: new Date() });

  const order = await repo.createOrder({
    userId,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    subtotal: summary.subtotal,
    deliveryFee: summary.delivery_fee,
    totalAmount: summary.total_amount,
    etaMinutes: summary.estimated_eta_minutes ?? 25,
    deliveryAddress: user.address || `${user.city} Central`,
    deliveryCity: user.city,
    items: cart.items.map((item) => ({
      dishId: item.dishId,
      dishName: item.dish.name,
      unitPrice: item.dish.price,
      quantity: item.quantity,
      spiceLevel: item.dish.spice_level,
      vegType: item.dish.veg_type,
    })),
  });

  await repo.clearCart(userId);
  orderSimulator.emit(order, 'Order placed with restaurant.');
  orderSimulator.start(order.id);
  return order;
}

export async function trackOrder(userId: string, orderId: string): Promise<OrderRecord> {
  const order = await getRepository().getOrderById(orderId);
  if (!order || order.userId !== userId) {
    throw new AppError('NOT_FOUND', `Order "${orderId}" was not found.`, 404);
  }
  return order;
}

export async function listOrders(userId: string): Promise<OrderRecord[]> {
  return getRepository().listOrdersByUser(userId);
}

export async function cancelOrder(userId: string, orderId: string): Promise<OrderRecord> {
  const repo = getRepository();
  const order = await repo.getOrderById(orderId);
  if (!order || order.userId !== userId) {
    throw new AppError('NOT_FOUND', `Order "${orderId}" was not found.`, 404);
  }
  if (order.status === 'CANCELLED') {
    throw new AppError('ALREADY_CANCELLED', 'This order is already cancelled.', 409);
  }
  if (order.status === 'DELIVERED') {
    throw new AppError('CANNOT_CANCEL', 'Delivered orders cannot be cancelled.', 409);
  }
  if (order.status === 'OUT_FOR_DELIVERY') {
    throw new AppError(
      'CANNOT_CANCEL',
      'Orders already out for delivery cannot be cancelled.',
      409
    );
  }

  orderSimulator.stop(orderId);
  const cancelled = await repo.transitionOrderStatus(
    orderId,
    'CANCELLED',
    'Order cancelled by user.'
  );
  orderSimulator.emit(cancelled, 'Order cancelled by user.');
  return cancelled;
}
