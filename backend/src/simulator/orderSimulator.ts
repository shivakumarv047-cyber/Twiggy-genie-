import { EventEmitter } from 'node:events';
import { config } from '../config.js';
import { getRepository } from '../db/index.js';
import type { OrderRecord, OrderStatus } from '../db/types.js';

export const ORDER_FLOW: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const STATUS_NOTES: Record<OrderStatus, string> = {
  PLACED: 'Order placed with restaurant.',
  ACCEPTED: 'Restaurant accepted your order and assigned a chef.',
  PREPARING: 'Freshly cooking your dishes in the kitchen.',
  OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way!',
  DELIVERED: 'Order delivered. Enjoy your meal!',
  CANCELLED: 'Order was cancelled.',
};

export interface OrderUpdateEvent {
  orderId: string;
  userId: string;
  status: OrderStatus;
  note: string;
  order: OrderRecord;
  timestamp: string;
}

class OrderSimulator {
  private emitter = new EventEmitter();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor() {
    this.emitter.setMaxListeners(200);
  }

  subscribe(userId: string, handler: (evt: OrderUpdateEvent) => void): () => void {
    const channel = `user:${userId}`;
    this.emitter.on(channel, handler);
    return () => {
      this.emitter.off(channel, handler);
    };
  }

  subscribeOrder(orderId: string, handler: (evt: OrderUpdateEvent) => void): () => void {
    const channel = `order:${orderId}`;
    this.emitter.on(channel, handler);
    return () => {
      this.emitter.off(channel, handler);
    };
  }

  emit(order: OrderRecord, note: string): void {
    const evt: OrderUpdateEvent = {
      orderId: order.id,
      userId: order.userId,
      status: order.status,
      note,
      order,
      timestamp: new Date().toISOString(),
    };
    this.emitter.emit(`user:${order.userId}`, evt);
    this.emitter.emit(`order:${order.id}`, evt);
  }

  start(orderId: string, stepMs = config.orderSimStepMs): void {
    this.stop(orderId);
    if (stepMs <= 0) return;

    const scheduleNext = async () => {
      const repo = getRepository();
      const order = await repo.getOrderById(orderId);
      if (!order) {
        this.timers.delete(orderId);
        return;
      }
      if (order.status === 'CANCELLED' || order.status === 'DELIVERED') {
        this.timers.delete(orderId);
        return;
      }
      const idx = ORDER_FLOW.indexOf(order.status);
      if (idx < 0 || idx >= ORDER_FLOW.length - 1) {
        this.timers.delete(orderId);
        return;
      }
      const nextStatus = ORDER_FLOW[idx + 1];
      const note = STATUS_NOTES[nextStatus];
      const updated = await repo.transitionOrderStatus(orderId, nextStatus, note);
      this.emit(updated, note);

      if (nextStatus !== 'DELIVERED') {
        const timer = setTimeout(scheduleNext, stepMs);
        timer.unref?.();
        this.timers.set(orderId, timer);
      } else {
        this.timers.delete(orderId);
      }
    };

    const timer = setTimeout(scheduleNext, stepMs);
    timer.unref?.();
    this.timers.set(orderId, timer);
  }

  stop(orderId: string): void {
    const existing = this.timers.get(orderId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(orderId);
    }
  }

  stopAll(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}

export const orderSimulator = new OrderSimulator();
