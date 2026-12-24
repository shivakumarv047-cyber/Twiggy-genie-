import { PrismaClient, type Prisma } from '@prisma/client';
import type {
  CartRecord,
  ChatMessageRecord,
  DishRecord,
  GroupCartRecord,
  OrderConfirmationRecord,
  OrderRecord,
  OrderStatus,
  Repository,
  RestaurantFilterQuery,
  RestaurantRecord,
  UserRecord,
} from './types.js';

export class PrismaRepository implements Repository {
  private prisma: PrismaClient;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? new PrismaClient();
  }

  getClient(): PrismaClient {
    return this.prisma;
  }

  async createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
    return this.prisma.user.create({
      data: {
        email: input.email.trim().toLowerCase(),
        name: input.name,
        passwordHash: input.passwordHash,
        address: input.address,
        city: input.city,
        lat: input.lat,
        lng: input.lng,
        diet: input.diet,
        allergens: input.allergens,
        defaultBudget: input.defaultBudget,
        isEvalUser: input.isEvalUser,
      },
    }) as Promise<UserRecord>;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    }) as Promise<UserRecord | null>;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } }) as Promise<UserRecord | null>;
  }

  async updateUser(
    id: string,
    patch: Partial<Pick<UserRecord, 'name' | 'address' | 'city' | 'lat' | 'lng' | 'diet' | 'allergens' | 'defaultBudget'>>
  ): Promise<UserRecord> {
    return this.prisma.user.update({ where: { id }, data: patch }) as Promise<UserRecord>;
  }

  async listRestaurants(filter: RestaurantFilterQuery): Promise<RestaurantRecord[]> {
    const where: Prisma.RestaurantWhereInput = {};
    if (filter.city) where.city = { equals: filter.city.trim(), mode: 'insensitive' };
    if (filter.cuisine) where.cuisine = { contains: filter.cuisine.trim(), mode: 'insensitive' };
    if (filter.priceBandMax !== undefined) where.price_band = { lte: filter.priceBandMax };
    if (filter.minRating !== undefined) where.rating = { gte: filter.minRating };
    if (filter.onlyOpen) where.is_open = true;
    if (filter.search) {
      where.OR = [
        { name: { contains: filter.search.trim(), mode: 'insensitive' } },
        { cuisine: { contains: filter.search.trim(), mode: 'insensitive' } },
      ];
    }
    return this.prisma.restaurant.findMany({ where, orderBy: { id: 'asc' } });
  }

  async getRestaurantById(id: string): Promise<RestaurantRecord | null> {
    return this.prisma.restaurant.findUnique({ where: { id } });
  }

  async getDishesByRestaurant(restaurantId: string): Promise<DishRecord[]> {
    return this.prisma.dish.findMany({
      where: { restaurant_id: restaurantId },
      orderBy: { id: 'asc' },
    }) as Promise<DishRecord[]>;
  }

  async getDishById(id: string): Promise<DishRecord | null> {
    return this.prisma.dish.findUnique({ where: { id } }) as Promise<DishRecord | null>;
  }

  async getAllDishes(filter?: { city?: string }): Promise<DishRecord[]> {
    return this.prisma.dish.findMany({
      where: filter?.city
        ? { restaurant: { city: { equals: filter.city.trim(), mode: 'insensitive' } } }
        : undefined,
      orderBy: { id: 'asc' },
    }) as Promise<DishRecord[]>;
  }

  async getOrCreateCart(userId: string): Promise<CartRecord> {
    const existing = await this.prisma.cart.findUnique({
      where: { userId },
      include: { items: { include: { dish: true }, orderBy: { dishId: 'asc' } } },
    });
    if (existing) return existing as unknown as CartRecord;
    return this.prisma.cart.create({
      data: { userId },
      include: { items: { include: { dish: true } } },
    }) as unknown as CartRecord;
  }

  async setCartItem(userId: string, restaurantId: string, dishId: string, quantity: number): Promise<CartRecord> {
    const cart = await this.getOrCreateCart(userId);
    await this.prisma.$transaction(async (tx) => {
      if (cart.restaurantId && cart.restaurantId !== restaurantId) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }
      if (quantity <= 0) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id, dishId } });
      } else {
        await tx.cartItem.upsert({
          where: { cartId_dishId: { cartId: cart.id, dishId } },
          create: { cartId: cart.id, dishId, quantity },
          update: { quantity },
        });
      }
      const remaining = await tx.cartItem.count({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: {
          restaurantId: remaining === 0 ? null : restaurantId,
          version: { increment: 1 },
        },
      });
    });
    return this.getOrCreateCart(userId);
  }

  async removeCartItem(userId: string, dishId: string): Promise<CartRecord> {
    const cart = await this.getOrCreateCart(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, dishId } });
      const remaining = await tx.cartItem.count({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: {
          restaurantId: remaining === 0 ? null : cart.restaurantId,
          version: { increment: 1 },
        },
      });
    });
    return this.getOrCreateCart(userId);
  }

  async clearCart(userId: string): Promise<CartRecord> {
    const cart = await this.getOrCreateCart(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null, version: { increment: 1 } },
      });
    });
    return this.getOrCreateCart(userId);
  }

  async createConfirmation(
    input: Omit<OrderConfirmationRecord, 'id' | 'createdAt' | 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>
  ): Promise<OrderConfirmationRecord> {
    return this.prisma.orderConfirmation.create({ data: input });
  }

  async getConfirmationById(id: string): Promise<OrderConfirmationRecord | null> {
    return this.prisma.orderConfirmation.findUnique({ where: { id } });
  }

  async updateConfirmation(
    id: string,
    patch: Partial<Pick<OrderConfirmationRecord, 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>>
  ): Promise<OrderConfirmationRecord> {
    return this.prisma.orderConfirmation.update({ where: { id }, data: patch });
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
    return this.prisma.order.create({
      data: {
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
        items: { create: input.items },
        events: {
          create: { status: 'PLACED', note: 'Order placed with restaurant.' },
        },
      },
      include: {
        items: true,
        events: { orderBy: { createdAt: 'asc' } },
      },
    }) as unknown as OrderRecord;
  }

  async getOrderById(id: string): Promise<OrderRecord | null> {
    return this.prisma.order.findUnique({
      where: { id },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
    }) as unknown as OrderRecord | null;
  }

  async listOrdersByUser(userId: string): Promise<OrderRecord[]> {
    return this.prisma.order.findMany({
      where: { userId },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    }) as unknown as OrderRecord[];
  }

  async transitionOrderStatus(orderId: string, status: OrderStatus, note: string): Promise<OrderRecord> {
    return this.prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        events: { create: { status, note } },
      },
      include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
    }) as unknown as OrderRecord;
  }

  async addChatMessage(input: {
    userId: string;
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
    toolCalls?: unknown;
  }): Promise<ChatMessageRecord> {
    return this.prisma.chatMessage.create({
      data: {
        userId: input.userId,
        sessionId: input.sessionId,
        role: input.role,
        content: input.content,
        toolCalls: (input.toolCalls ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    }) as unknown as ChatMessageRecord;
  }

  async listChatMessages(userId: string, sessionId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { userId, sessionId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.reverse() as unknown as ChatMessageRecord[];
  }

  async clearChatSession(userId: string, sessionId: string): Promise<void> {
    await this.prisma.chatMessage.deleteMany({ where: { userId, sessionId } });
  }

  async createGroupCart(input: {
    ownerId: string;
    title: string;
    restaurantId?: string | null;
    shareCode: string;
  }): Promise<GroupCartRecord> {
    return this.prisma.groupCart.create({
      data: {
        shareCode: input.shareCode,
        ownerId: input.ownerId,
        restaurantId: input.restaurantId ?? null,
        title: input.title,
      },
      include: { items: { include: { dish: true }, orderBy: { createdAt: 'asc' } } },
    }) as unknown as GroupCartRecord;
  }

  async getGroupCartByCode(shareCode: string): Promise<GroupCartRecord | null> {
    return this.prisma.groupCart.findUnique({
      where: { shareCode },
      include: { items: { include: { dish: true }, orderBy: { createdAt: 'asc' } } },
    }) as unknown as GroupCartRecord | null;
  }

  async addGroupCartItem(input: {
    groupCartId: string;
    restaurantId: string;
    dishId: string;
    addedByName: string;
    quantity: number;
  }): Promise<GroupCartRecord> {
    const existing = await this.prisma.groupCart.findUnique({ where: { id: input.groupCartId } });
    if (!existing) throw new Error(`Group cart not found: ${input.groupCartId}`);
    if (existing.restaurantId && existing.restaurantId !== input.restaurantId) {
      throw new Error('All items in a group cart must come from the same restaurant.');
    }
    return this.prisma.groupCart.update({
      where: { id: input.groupCartId },
      data: {
        restaurantId: input.restaurantId,
        items: {
          create: {
            dishId: input.dishId,
            addedByName: input.addedByName,
            quantity: input.quantity,
          },
        },
      },
      include: { items: { include: { dish: true }, orderBy: { createdAt: 'asc' } } },
    }) as unknown as GroupCartRecord;
  }
}
