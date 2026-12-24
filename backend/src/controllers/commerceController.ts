import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import {
  addToCart,
  clearCart,
  removeFromCart,
  updateCartItemQuantity,
  viewCart,
} from '../services/cartService.js';
import {
  acknowledgeConfirmation,
  cancelOrder,
  getConfirmationDetails,
  listOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../services/orderService.js';
import { orderSimulator } from '../simulator/orderSimulator.js';

const AddItemSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
  replace_if_different_restaurant: z.boolean().optional(),
});

const UpdateItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

const PlaceOrderSchema = z.object({
  confirmation_id: z.string().min(1),
});

const ConfirmPreviewSchema = z.object({
  confirmation_id: z.string().min(1),
});

export async function handleViewCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await viewCart(req.user!.id));
  } catch (err) {
    next(err);
  }
}

export async function handleAddToCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = AddItemSchema.parse(req.body);
    const result = await addToCart(req.user!.id, {
      dishId: input.dish_id,
      quantity: input.quantity,
      replaceIfDifferentRestaurant: input.replace_if_different_restaurant,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateCartItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = UpdateItemSchema.parse(req.body);
    const result = await updateCartItemQuantity(req.user!.id, String(req.params.dishId), input.quantity);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleRemoveCartItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await removeFromCart(req.user!.id, String(req.params.dishId)));
  } catch (err) {
    next(err);
  }
}

export async function handleClearCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await clearCart(req.user!.id));
  } catch (err) {
    next(err);
  }
}

export async function handlePreviewOrder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await previewOrder(req.user!.id));
  } catch (err) {
    next(err);
  }
}

export async function handleGetConfirmation(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await getConfirmationDetails(req.user!.id, String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function handleAcknowledgePreview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = ConfirmPreviewSchema.parse(req.body);
    res.json(await acknowledgeConfirmation(req.user!.id, input.confirmation_id));
  } catch (err) {
    next(err);
  }
}

export async function handlePlaceOrder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = PlaceOrderSchema.parse(req.body);
    const order = await placeOrder(req.user!.id, {
      confirmationId: input.confirmation_id,
    });
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
}

export async function handleListOrders(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json({ orders: await listOrders(req.user!.id) });
  } catch (err) {
    next(err);
  }
}

export async function handleTrackOrder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await trackOrder(req.user!.id, String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function handleCancelOrder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await cancelOrder(req.user!.id, String(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function handleOrderStream(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const orderId = String(req.params.id);
    const order = await trackOrder(req.user!.id, orderId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const write = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    write('snapshot', order);

    const unsubscribe = orderSimulator.subscribeOrder(orderId, (evt) => {
      write('status', evt);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  } catch (err) {
    next(err);
  }
}
