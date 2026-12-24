import { z } from 'zod';

export const VegTypeSchema = z.enum(['veg', 'egg', 'nonveg']);
export const OrderStatusSchema = z.enum([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
]);

// --- Tool 1: search_restaurants ---
export const SearchRestaurantsInputShape = {
  city: z.string().optional().describe('City name (Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai). Defaults to user profile city.'),
  cuisine: z.string().optional().describe('Cuisine filter, e.g. South Indian, Chinese, Biryani, Street Food, Healthy, Desserts, North Indian, Seafood.'),
  search: z.string().optional().describe('Search keyword matching restaurant name or cuisine.'),
  veg: z.union([z.boolean(), VegTypeSchema]).optional().describe('Filter dishes by veg_type (true/"veg", "egg", "nonveg").'),
  jain_only: z.boolean().optional().describe('If true, only include restaurants with jain_friendly veg dishes.'),
  max_price: z.number().int().positive().optional().describe('Maximum dish price in rupees.'),
  min_rating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0 to 5).'),
  max_spice: z.number().int().min(0).max(5).optional().describe('Maximum dish spice_level (0 to 5).'),
  max_eta: z.number().int().positive().optional().describe('Maximum delivery ETA in minutes (prep_minutes + distance-based travel).'),
  only_open: z.boolean().optional().describe('If true, exclude closed restaurants.'),
  limit: z.number().int().min(1).max(30).optional().describe('Max number of restaurants to return.'),
};

export const SearchRestaurantsOutputShape = {
  security_notice: z.string(),
  city: z.string(),
  total: z.number(),
  restaurants: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      cuisine: z.string(),
      untrusted_description: z.string().nullable().optional(),
      injection_detected: z.boolean(),
      description_redacted: z.boolean(),
      rating: z.number(),
      open_hours: z.string(),
      is_open: z.boolean(),
      price_band: z.number(),
      distance_km: z.number(),
      travel_minutes: z.number(),
      estimated_eta_minutes: z.number(),
      matching_dish_count: z.number(),
      min_dish_price: z.number().nullable(),
      safe_sample_dishes: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          price: z.number(),
          veg_type: VegTypeSchema,
          jain_friendly: z.boolean(),
          spice_level: z.number(),
          prep_minutes: z.number(),
          eta_minutes: z.number(),
          rating: z.number(),
          allergens: z.array(z.string()),
        })
      ),
    })
  ),
};

// --- Tool 2: get_menu ---
export const GetMenuInputShape = {
  restaurant_id: z.string().min(1).describe('Exact restaurant id, e.g. R001.'),
  only_safe: z.boolean().optional().describe('If true, only return dishes compatible with the user diet and allergens.'),
  veg: z.union([z.boolean(), VegTypeSchema]).optional(),
  jain_only: z.boolean().optional(),
  max_price: z.number().int().positive().optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  search: z.string().optional(),
};

export const DishSummarySchema = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: VegTypeSchema,
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  eta_minutes: z.number(),
  travel_minutes: z.number(),
  safe_for_user: z.boolean(),
  safety_violations: z.array(z.string()),
});

export const GetMenuOutputShape = {
  security_notice: z.string(),
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    untrusted_description: z.string().nullable().optional(),
    injection_detected: z.boolean(),
    description_redacted: z.boolean(),
    rating: z.number(),
    open_hours: z.string(),
    is_open: z.boolean(),
    price_band: z.number(),
    distance_km: z.number(),
    travel_minutes: z.number(),
  }),
  dishes: z.array(DishSummarySchema),
};

// --- Tool 3: add_to_cart ---
export const AddToCartInputShape = {
  dish_id: z.string().min(1).describe('Exact dish id, e.g. D0001.'),
  quantity: z.number().int().min(1).max(50).default(1).describe('Quantity to add (default 1).'),
};

export const CartSummarySchema = z.object({
  cart_id: z.string(),
  user_id: z.string(),
  restaurant_id: z.string().nullable(),
  restaurant_name: z.string().nullable(),
  restaurant_is_open: z.boolean().nullable(),
  version: z.number(),
  cart_hash: z.string(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      veg_type: z.string(),
      jain_friendly: z.boolean(),
      spice_level: z.number(),
      allergens: z.array(z.string()),
      unit_price: z.number(),
      quantity: z.number(),
      line_total: z.number(),
      prep_minutes: z.number(),
    })
  ),
  item_count: z.number(),
  subtotal: z.number(),
  delivery_fee: z.number(),
  total_amount: z.number(),
  estimated_eta_minutes: z.number().nullable(),
  requires_second_confirmation: z.boolean(),
});

// --- Tool 4: view_cart ---
export const ViewCartInputShape = {};

// --- Tool 5: preview_order ---
export const PreviewOrderInputShape = {};

export const PreviewOrderOutputShape = {
  confirmation_id: z.string(),
  expires_at: z.string(),
  cart_hash: z.string(),
  requires_second_confirmation: z.boolean(),
  high_value_threshold: z.number(),
  approval_url: z.string(),
  approval_instructions: z.string(),
  summary: CartSummarySchema,
  delivery_address: z.string(),
  delivery_city: z.string(),
  message: z.string(),
};

// --- Tool 6: place_order ---
// No bypass flag is exposed: high-value (> ₹2,000) orders can only succeed after
// two separate server-verified user confirmations via /approve/<id> or POST /api/orders/confirm-step.
export const PlaceOrderInputShape = {
  confirmation_id: z.string().min(1).describe('Expiring single-use confirmation_id returned by preview_order.'),
};

export const OrderSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  restaurant_id: z.string(),
  restaurant_name: z.string(),
  status: OrderStatusSchema,
  subtotal: z.number(),
  delivery_fee: z.number(),
  total_amount: z.number(),
  eta_minutes: z.number(),
  delivery_address: z.string(),
  delivery_city: z.string(),
  created_at: z.string(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      dish_name: z.string(),
      unit_price: z.number(),
      quantity: z.number(),
      spice_level: z.number(),
      veg_type: VegTypeSchema,
    })
  ),
  events: z.array(
    z.object({
      status: OrderStatusSchema,
      note: z.string(),
      created_at: z.string(),
    })
  ),
});

// --- Tool 7: track_order ---
export const TrackOrderInputShape = {
  order_id: z.string().min(1).describe('The order id to track.'),
};

// --- Tool 8: cancel_order ---
export const CancelOrderInputShape = {
  order_id: z.string().min(1).describe('The order id to cancel.'),
};
