export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
}

export interface DishItem {
  id: string;
  restaurant_id?: string;
  restaurant_name?: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  eta_minutes?: number;
  rating: number;
  safe_for_user?: boolean;
  safety_violations?: string[];
}

export interface RestaurantCardData {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string | null;
  untrusted_description: string | null;
  injection_detected: boolean;
  description_redacted: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
  estimated_eta_minutes: number;
  matching_dish_count: number;
  min_dish_price: number | null;
  safe_sample_dishes: DishItem[];
}

export interface CartItem {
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
}

export interface CartSummary {
  cart_id: string;
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  version: number;
  cart_hash: string;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  estimated_eta_minutes: number | null;
  requires_second_confirmation: boolean;
}

export interface PreviewOrderData {
  confirmation_id: string;
  expires_at: string;
  cart_hash: string;
  requires_second_confirmation: boolean;
  high_value_threshold: number;
  summary: CartSummary;
  delivery_address: string;
  delivery_city: string;
  message: string;
}

export interface OrderData {
  id: string;
  userId?: string;
  user_id?: string;
  restaurantId?: string;
  restaurant_id?: string;
  restaurantName?: string;
  restaurant_name?: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee?: number;
  delivery_fee?: number;
  totalAmount?: number;
  total_amount?: number;
  etaMinutes?: number;
  eta_minutes?: number;
  deliveryAddress?: string;
  delivery_address?: string;
  deliveryCity?: string;
  delivery_city?: string;
  createdAt?: string;
  created_at?: string;
  items: Array<{
    dishId?: string;
    dish_id?: string;
    dishName?: string;
    dish_name?: string;
    unitPrice?: number;
    unit_price?: number;
    quantity: number;
    spiceLevel?: number;
    spice_level?: number;
    vegType?: VegType;
    veg_type?: VegType;
  }>;
  events: Array<{
    status: OrderStatus;
    note: string;
    createdAt?: string;
    created_at?: string;
  }>;
}

export interface ToolTraceItem {
  id: string;
  toolName: string;
  args: unknown;
  result?: unknown;
  isError?: boolean;
  durationMs?: number;
}
