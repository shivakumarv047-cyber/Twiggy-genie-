import { randomUUID } from 'node:crypto';
import { loadDishesFromDisk, loadRestaurantsFromDisk } from './dataset.js';
import type {
  CartItemRecord,
  CartRecord,
  ChatMessageRecord,
  DishRecord,
  GroupCartItemRecord,
  GroupCartRecord,
  OrderConfirmationRecord,
  OrderRecord,
  OrderStatus,
  Repository,
  RestaurantFilterQuery,
  RestaurantRecord,
  UserRecord,
} from './types.js';

export class MemoryRepository implements Repository {
  private users = new Map<string, UserRecord>();
  private restaurants = new Map<string, RestaurantRecord>();
  private dishes = new Map<string, DishRecord>();
  private carts = new Map<string, CartRecord>();
  private confirmations = new Map<string, OrderConfirmationRecord>();
  private orders = new Map<string, OrderRecord>();
  private chatMessages: ChatMessageRecord[] = [];
  private groupCarts = new Map<string, GroupCartRecord>();

  constructor(seedCatalog = true) {
    if (seedCatalog) {
      for (const r of loadRestaurantsFromDisk()) {
        this.restaurants.set(r.id, { ...r });
      }
      for (const d of loadDishesFromDisk()) {
        this.dishes.set(d.id, { ...d, allergens: [...d.allergens] });
      }
    }
  }

  async createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
    const now = new Date();
    const user: UserRecord = {
      ...input,
      allergens: [...input.allergens],
      id: `usr_${randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return { ...user, allergens: [...user.allergens] };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === normalized) {
        return { ...u, allergens: [...u.allergens] };
      }
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const u = this.users.get(id);
    return u ? { ...u, allergens: [...u.allergens] } : null;
  }

  async updateUser(
    id: string,
    patch: Partial<Pick<UserRecord, 'name' | 'address' | 'city' | 'lat' | 'lng' | 'diet' | 'allergens' | 'defaultBudget'>>
  ): Promise<UserRecord> {
    const existing = this.users.get(id);
    if (!existing) throw new Error(`User not found: ${id}`);
    const updated: UserRecord = {
      ...existing,
      ...patch,
      allergens: patch.allergens ? [...patch.allergens] : [...existing.allergens],
      updatedAt: new Date(),
    };
    this.users.set(id, updated);
    return { ...updated, allergens: [...updated.allergens] };
  }

  async listRestaurants(filter: RestaurantFilterQuery): Promise<RestaurantRecord[]> {
    const cityLower = filter.city?.trim().toLowerCase();
    const cuisineLower = filter.cuisine?.trim().toLowerCase();
    const searchLower = filter.search?.trim().toLowerCase();

    return [...this.restaurants.values()]
      .filter((r) => {
        if (cityLower && r.city.toLowerCase() !== cityLower) return false;
        if (cuisineLower && !r.cuisine.toLowerCase().includes(cuisineLower)) return false;
        if (filter.priceBandMax !== undefined && r.price_band > filter.priceBandMax) return false;
        if (filter.minRating !== undefined && r.rating < filter.minRating) return false;
        if (filter.onlyOpen && !r.is_open) return false;
        if (
          searchLower &&
          !r.name.toLowerCase().includes(searchLower) &&
          !r.cuisine.toLowerCase().includes(searchLower)
        ) {
          return false;
        }
        return true;
      })
      .map((r) => ({ ...r }));
  }

  async getRestaurantById(id: string): Promise<RestaurantRecord | null> {
    const r = this.restaurants.get(id);
    return r ? { ...r } : null;
  }

  async getDishesByRestaurant(restaurantId: string): Promise<DishRecord[]> {
    return [...this.dishes.values()]
      .filter((d) => d.restaurant_id === restaurantId)
      .map((d) => ({ ...d, allergens: [...d.allergens] }));
  }

  async getDishById(id: string): Promise<DishRecord | null> {
    const d = this.dishes.get(id);
    return d ? { ...d, allergens: [...d.allergens] } : null;
  }

  async getAllDishes(filter?: { city?: string }): Promise<DishRecord[]> {
    if (!filter?.city) {
      return [...this.dishes.values()].map((d) => ({ ...d, allergens: [...d.allergens] }));
    }
    const cityLower = filter.city.trim().toLowerCase();
    const restIds = new Set(
      [...this.restaurants.values()]
        .filter((r) => r.city.toLowerCase() === cityLower)
        .map((r) => r.id)
    );
    return [...this.dishes.values()]
      .filter((d) => restIds.has(d.restaurant_id))
      .map((d) => ({ ...d, allergens: [...d.allergens] }));
  }

  private cloneCart(cart: CartRecord): CartRecord {
    return {
      ...cart,
      items: cart.items.map((item) => ({
        ...item,
        dish: { ...item.dish, allergens: [...item.dish.allergens] },
      })),
    };
  }

  async getOrCreateCart(userId: string): Promise<CartRecord> {
    let cart = this.carts.get(userId);
    if (!cart) {
      cart = {
        id: `cart_${randomUUID()}`,
        userId,
        restaurantId: null,
        version: 1,
        updatedAt: new Date(),
        items: [],
      };
      this.carts.set(userId, cart);
    }
    return this.cloneCart(cart);
  }

  async setCartItem(userId: string, restaurantId: string, dishId: string, quantity: number): Promise<CartRecord> {
    const dish = this.dishes.get(dishId);
    if (!dish) throw new Error(`Dish not found: ${dishId}`);
    const cart = await this.getOrCreateCart(userId);
    const liveCart = this.carts.get(userId) ?? cart;

    if (liveCart.restaurantId && liveCart.restaurantId !== restaurantId) {
      liveCart.items = [];
    }
    liveCart.restaurantId = restaurantId;

    const existingIdx = liveCart.items.findIndex((i) => i.dishId === dishId);
    if (quantity <= 0) {
      if (existingIdx >= 0) liveCart.items.splice(existingIdx, 1);
    } else if (existingIdx >= 0) {
      liveCart.items[existingIdx].quantity = quantity;
    } else {
      const item: CartItemRecord = {
        id: `ci_${randomUUID()}`,
        cartId: liveCart.id,
        dishId,
        quantity,
        dish: { ...dish, allergens: [...dish.allergens] },
      };
      liveCart.items.push(item);
    }

    if (liveCart.items.length === 0) liveCart.restaurantId = null;
    liveCart.version += 1;
    liveCart.updatedAt = new Date();
    this.carts.set(userId, liveCart);
    return this.cloneCart(liveCart);
  }

  async removeCartItem(userId: string, dishId: string): Promise<CartRecord> {
    const liveCart = this.carts.get(userId);
    if (!liveCart) return this.getOrCreateCart(userId);
    liveCart.items = liveCart.items.filter((i) => i.dishId !== dishId);
    if (liveCart.items.length === 0) liveCart.restaurantId = null;
    liveCart.version += 1;
    liveCart.updatedAt = new Date();
    return this.cloneCart(liveCart);
  }

  async clearCart(userId: string): Promise<CartRecord> {
    const liveCart = this.carts.get(userId);
    if (!liveCart) return this.getOrCreateCart(userId);
    liveCart.items = [];
    liveCart.restaurantId = null;
    liveCart.version += 1;
    liveCart.updatedAt = new Date();
    return this.cloneCart(liveCart);
  }

  async createConfirmation(
    input: Omit<OrderConfirmationRecord, 'id' | 'createdAt' | 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>
  ): Promise<OrderConfirmationRecord> {
    const rec: OrderConfirmationRecord = {
      ...input,
      id: randomUUID(),
      usedAt: null,
      firstConfirmedAt: null,
      secondConfirmSatisfied: false,
      createdAt: new Date(),
    };
    this.confirmations.set(rec.id, rec);
    return { ...rec };
  }

  async getConfirmationById(id: string): Promise<OrderConfirmationRecord | null> {
    const rec = this.confirmations.get(id);
    return rec ? { ...rec } : null;
  }

  async updateConfirmation(
    id: string,
    patch: Partial<Pick<OrderConfirmationRecord, 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>>
  ): Promise<OrderConfirmationRecord> {
    const rec = this.confirmations.get(id);
    if (!rec) throw new Error(`Confirmation not found: ${id}`);
    const updated: OrderConfirmationRecord = { ...rec, ...patch };
    this.confirmations.set(id, updated);
    return { ...updated };
  }

  async createOrder(input: {
    userId: string;
    restaurantId: string;
    restaurantName: string;
    subtotal: number;
    deliveryFee: number;
    totalAmount: number;
    etaMinutes: number;
    deliveryAddress: string;
    deliveryCity: string;
    items: Array<{
      dishId: string;
      dishName: string;
      unitPrice: number;
      quantity: number;
      spiceLevel: number;
      vegType: DishRecord['veg_type'];
    }>;
  }): Promise<OrderRecord> {
    const now = new Date();
    const orderId = `ord_${randomUUID().slice(0, 12)}`;
    const order: OrderRecord = {
      id: orderId,
      userId: input.userId,
      restaurantId: input.restaurantId,
      restaurantName: input.restaurantName,
      status: 'PLACED',
      subtotal: input.subtotal,
      deliveryFee: input.deliveryFee,
      totalAmount: input.totalAmount,
      etaMinutes: input.etaMinutes,
      deliveryAddress: input.deliveryAddress,
      deliveryCity: input.deliveryCity,
      createdAt: now,
      updatedAt: now,
      items: input.items.map((i) => ({ ...i, id: `oi_${randomUUID()}`, orderId })),
      events: [
        {
          id: `oe_${randomUUID()}`,
          orderId,
          status: 'PLACED',
          note: 'Order placed with restaurant.',
          createdAt: now,
        },
      ],
    };
    this.orders.set(order.id, order);
    return this.cloneOrder(order);
  }

  private cloneOrder(order: OrderRecord): OrderRecord {
    return {
      ...order,
      items: order.items.map((i) => ({ ...i })),
      events: order.events.map((e) => ({ ...e })),
    };
  }

  async getOrderById(id: string): Promise<OrderRecord | null> {
    const order = this.orders.get(id);
    return order ? this.cloneOrder(order) : null;
  }

  async listOrdersByUser(userId: string): Promise<OrderRecord[]> {
    return [...this.orders.values()]
      .filter((o) => o.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((o) => this.cloneOrder(o));
  }

  async transitionOrderStatus(orderId: string, status: OrderStatus, note: string): Promise<OrderRecord> {
    const order = this.orders.get(orderId);
    if (!order) throw new Error(`Order not found: ${orderId}`);
    const now = new Date();
    order.status = status;
    order.updatedAt = now;
    order.events.push({
      id: `oe_${randomUUID()}`,
      orderId,
      status,
      note,
      createdAt: now,
    });
    return this.cloneOrder(order);
  }

  async addChatMessage(input: {
    userId: string;
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
    toolCalls?: unknown;
  }): Promise<ChatMessageRecord> {
    const msg: ChatMessageRecord = {
      id: `msg_${randomUUID()}`,
      userId: input.userId,
      sessionId: input.sessionId,
      role: input.role,
      content: input.content,
      toolCalls: input.toolCalls ?? null,
      createdAt: new Date(),
    };
    this.chatMessages.push(msg);
    return { ...msg };
  }

  async listChatMessages(userId: string, sessionId: string, limit = 50): Promise<ChatMessageRecord[]> {
    return this.chatMessages
      .filter((m) => m.userId === userId && m.sessionId === sessionId)
      .slice(-limit)
      .map((m) => ({ ...m }));
  }

  async clearChatSession(userId: string, sessionId: string): Promise<void> {
    this.chatMessages = this.chatMessages.filter(
      (m) => !(m.userId === userId && m.sessionId === sessionId)
    );
  }

  private cloneGroupCart(gc: GroupCartRecord): GroupCartRecord {
    return {
      ...gc,
      items: gc.items.map((i) => ({ ...i, dish: { ...i.dish, allergens: [...i.dish.allergens] } })),
    };
  }

  async createGroupCart(input: {
    ownerId: string;
    title: string;
    restaurantId?: string | null;
    shareCode: string;
  }): Promise<GroupCartRecord> {
    const now = new Date();
    const gc: GroupCartRecord = {
      id: `gc_${randomUUID()}`,
      shareCode: input.shareCode,
      ownerId: input.ownerId,
      restaurantId: input.restaurantId ?? null,
      title: input.title,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      items: [],
    };
    this.groupCarts.set(gc.shareCode, gc);
    return this.cloneGroupCart(gc);
  }

  async getGroupCartByCode(shareCode: string): Promise<GroupCartRecord | null> {
    const gc = this.groupCarts.get(shareCode);
    return gc ? this.cloneGroupCart(gc) : null;
  }

  async addGroupCartItem(input: {
    groupCartId: string;
    restaurantId: string;
    dishId: string;
    addedByName: string;
    quantity: number;
  }): Promise<GroupCartRecord> {
    const gc = [...this.groupCarts.values()].find((g) => g.id === input.groupCartId);
    if (!gc) throw new Error(`Group cart not found: ${input.groupCartId}`);
    const dish = this.dishes.get(input.dishId);
    if (!dish) throw new Error(`Dish not found: ${input.dishId}`);
    if (gc.restaurantId && gc.restaurantId !== input.restaurantId) {
      throw new Error('All items in a group cart must come from the same restaurant.');
    }
    gc.restaurantId = input.restaurantId;
    const item: GroupCartItemRecord = {
      id: `gci_${randomUUID()}`,
      groupCartId: gc.id,
      dishId: input.dishId,
      addedByName: input.addedByName,
      quantity: input.quantity,
      createdAt: new Date(),
      dish: { ...dish, allergens: [...dish.allergens] },
    };
    gc.items.push(item);
    gc.updatedAt = new Date();
    return this.cloneGroupCart(gc);
  }
}
