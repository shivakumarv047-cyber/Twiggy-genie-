export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface RestaurantRecord {
  id: string; // R001..R120
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface DishRecord {
  id: string; // D0001..D3000
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number; // 0..5 in dataset
  allergens: string[];
  price: number; // rupees
  prep_minutes: number;
  rating: number;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
  isEvalUser: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

export interface CartItemRecord {
  id: string;
  cartId: string;
  dishId: string;
  quantity: number;
  dish: DishRecord;
}

export interface CartRecord {
  id: string;
  userId: string;
  restaurantId: string | null;
  version: number;
  updatedAt: Date;
  items: CartItemRecord[];
}

export interface OrderConfirmationRecord {
  id: string;
  userId: string;
  cartHash: string;
  restaurantId: string;
  totalAmount: number;
  requiresSecondConfirm: boolean;
  secondConfirmSatisfied: boolean;
  firstConfirmedAt: Date | null;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  dishId: string;
  dishName: string;
  unitPrice: number;
  quantity: number;
  spiceLevel: number;
  vegType: VegType;
}

export interface OrderEventRecord {
  id: string;
  orderId: string;
  status: OrderStatus;
  note: string;
  createdAt: Date;
}

export interface OrderRecord {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress: string;
  deliveryCity: string;
  createdAt: Date;
  updatedAt: Date;
  items: OrderItemRecord[];
  events: OrderEventRecord[];
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls: unknown | null;
  createdAt: Date;
}

export interface GroupCartItemRecord {
  id: string;
  groupCartId: string;
  dishId: string;
  addedByName: string;
  quantity: number;
  createdAt: Date;
  dish: DishRecord;
}

export interface GroupCartRecord {
  id: string;
  shareCode: string;
  ownerId: string;
  restaurantId: string | null;
  title: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  items: GroupCartItemRecord[];
}

export interface RestaurantFilterQuery {
  city?: string;
  cuisine?: string;
  search?: string;
  priceBandMax?: number;
  minRating?: number;
  onlyOpen?: boolean;
}

export interface Repository {
  // Users
  createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  updateUser(
    id: string,
    patch: Partial<Pick<UserRecord, 'name' | 'address' | 'city' | 'lat' | 'lng' | 'diet' | 'allergens' | 'defaultBudget'>>
  ): Promise<UserRecord>;

  // Catalog
  listRestaurants(filter: RestaurantFilterQuery): Promise<RestaurantRecord[]>;
  getRestaurantById(id: string): Promise<RestaurantRecord | null>;
  getDishesByRestaurant(restaurantId: string): Promise<DishRecord[]>;
  getDishById(id: string): Promise<DishRecord | null>;
  getAllDishes(filter?: { city?: string }): Promise<DishRecord[]>;

  // Cart
  getOrCreateCart(userId: string): Promise<CartRecord>;
  setCartItem(userId: string, restaurantId: string, dishId: string, quantity: number): Promise<CartRecord>;
  removeCartItem(userId: string, dishId: string): Promise<CartRecord>;
  clearCart(userId: string): Promise<CartRecord>;

  // Order confirmations
  createConfirmation(
    input: Omit<OrderConfirmationRecord, 'id' | 'createdAt' | 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>
  ): Promise<OrderConfirmationRecord>;
  getConfirmationById(id: string): Promise<OrderConfirmationRecord | null>;
  updateConfirmation(
    id: string,
    patch: Partial<Pick<OrderConfirmationRecord, 'usedAt' | 'firstConfirmedAt' | 'secondConfirmSatisfied'>>
  ): Promise<OrderConfirmationRecord>;

  // Orders
  createOrder(input: {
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
      vegType: VegType;
    }>;
  }): Promise<OrderRecord>;
  getOrderById(id: string): Promise<OrderRecord | null>;
  listOrdersByUser(userId: string): Promise<OrderRecord[]>;
  transitionOrderStatus(orderId: string, status: OrderStatus, note: string): Promise<OrderRecord>;

  // Chat history
  addChatMessage(input: {
    userId: string;
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
    toolCalls?: unknown;
  }): Promise<ChatMessageRecord>;
  listChatMessages(userId: string, sessionId: string, limit?: number): Promise<ChatMessageRecord[]>;
  clearChatSession(userId: string, sessionId: string): Promise<void>;

  // Group cart
  createGroupCart(input: { ownerId: string; title: string; restaurantId?: string | null; shareCode: string }): Promise<GroupCartRecord>;
  getGroupCartByCode(shareCode: string): Promise<GroupCartRecord | null>;
  addGroupCartItem(input: {
    groupCartId: string;
    restaurantId: string;
    dishId: string;
    addedByName: string;
    quantity: number;
  }): Promise<GroupCartRecord>;
}
