import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { getRepository } from '../db/index.js';
import type { OrderRecord, UserRecord } from '../db/types.js';
import { verifyToken } from '../services/authService.js';
import { addToCart, viewCart } from '../services/cartService.js';
import { getMenu, searchRestaurants } from '../services/catalogService.js';
import { isAppError } from '../services/errors.js';
import { cancelOrder, placeOrder, previewOrder, trackOrder } from '../services/orderService.js';
import {
  AddToCartInputShape,
  CancelOrderInputShape,
  CartSummarySchema,
  GetMenuInputShape,
  GetMenuOutputShape,
  OrderSchema,
  PlaceOrderInputShape,
  PreviewOrderInputShape,
  PreviewOrderOutputShape,
  SearchRestaurantsInputShape,
  SearchRestaurantsOutputShape,
  TrackOrderInputShape,
  ViewCartInputShape,
} from './schemas.js';

function serializeOrder(order: OrderRecord) {
  return {
    id: order.id,
    user_id: order.userId,
    restaurant_id: order.restaurantId,
    restaurant_name: order.restaurantName,
    status: order.status,
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee,
    total_amount: order.totalAmount,
    eta_minutes: order.etaMinutes,
    delivery_address: order.deliveryAddress,
    delivery_city: order.deliveryCity,
    created_at: order.createdAt.toISOString(),
    items: order.items.map((i) => ({
      dish_id: i.dishId,
      dish_name: i.dishName,
      unit_price: i.unitPrice,
      quantity: i.quantity,
      spice_level: i.spiceLevel,
      veg_type: i.vegType,
    })),
    events: order.events.map((e) => ({
      status: e.status,
      note: e.note,
      created_at: e.createdAt.toISOString(),
    })),
  };
}

function toToolError(err: unknown) {
  const payload = isAppError(err)
    ? { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) }
    : { code: 'INTERNAL_ERROR', message: err instanceof Error ? err.message : 'Unexpected error' };
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function toToolSuccess(data: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  };
}

export function createTwiggyMcpServer(user: UserRecord): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie',
    version: '1.0.0',
  });

  server.registerTool(
    'search_restaurants',
    {
      title: 'Search Restaurants',
      description:
        'Search open and closed restaurants across 6 Indian cities with filters for cuisine, veg/jain, price, rating, spice level, and delivery ETA (prep_minutes + distance-based travel). Respects user diet and allergens.',
      inputSchema: SearchRestaurantsInputShape,
      outputSchema: SearchRestaurantsOutputShape,
    },
    async (args) => {
      try {
        const result = await searchRestaurants(user, {
          city: args.city,
          cuisine: args.cuisine,
          search: args.search,
          veg: args.veg,
          jainOnly: args.jain_only,
          maxPrice: args.max_price,
          minRating: args.min_rating,
          maxSpice: args.max_spice,
          maxEta: args.max_eta,
          onlyOpen: args.only_open,
          limit: args.limit,
        });
        // Strip raw description & extra coords; for flagged restaurants, omit ALL description text
        // (neither raw description nor untrusted_description is sent to models or MCP clients).
        return toToolSuccess({
          security_notice: result.security_notice,
          city: result.city,
          total: result.total,
          restaurants: result.restaurants.map((r) => ({
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            ...(r.injection_detected ? {} : { untrusted_description: r.untrusted_description }),
            injection_detected: r.injection_detected,
            description_redacted: r.description_redacted,
            rating: r.rating,
            open_hours: r.open_hours,
            is_open: r.is_open,
            price_band: r.price_band,
            distance_km: r.distance_km,
            travel_minutes: r.travel_minutes,
            estimated_eta_minutes: r.estimated_eta_minutes,
            matching_dish_count: r.matching_dish_count,
            min_dish_price: r.min_dish_price,
            safe_sample_dishes: r.safe_sample_dishes,
          })),
        });
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'get_menu',
    {
      title: 'Get Restaurant Menu',
      description:
        'Fetch full dish list for a restaurant ID (e.g. R001) including exact veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, ETA, and user safety flags.',
      inputSchema: GetMenuInputShape,
      outputSchema: GetMenuOutputShape,
    },
    async (args) => {
      try {
        const result = await getMenu(user, args.restaurant_id, {
          onlySafe: args.only_safe,
          veg: args.veg,
          jainOnly: args.jain_only,
          maxPrice: args.max_price,
          maxSpice: args.max_spice,
          search: args.search,
        });
        const r = result.restaurant;
        return toToolSuccess({
          security_notice: result.security_notice,
          restaurant: {
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            ...(r.injection_detected ? {} : { untrusted_description: r.untrusted_description }),
            injection_detected: r.injection_detected,
            description_redacted: r.description_redacted,
            rating: r.rating,
            open_hours: r.open_hours,
            is_open: r.is_open,
            price_band: r.price_band,
            distance_km: r.distance_km,
            travel_minutes: r.travel_minutes,
          },
          dishes: result.dishes,
        });
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'add_to_cart',
    {
      title: 'Add Dish To Cart',
      description:
        'Add a dish (by exact dish_id e.g. D0001) to the authenticated user cart. Automatically rejects closed restaurants, diet violations, and user allergens.',
      inputSchema: AddToCartInputShape,
      outputSchema: CartSummarySchema.shape,
    },
    async (args) => {
      try {
        const result = await addToCart(user.id, {
          dishId: args.dish_id,
          quantity: args.quantity,
        });
        return toToolSuccess(result as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'view_cart',
    {
      title: 'View Cart',
      description: 'Inspect the authenticated user cart with totals, delivery fee, ETA, and cart_hash.',
      inputSchema: ViewCartInputShape,
      outputSchema: CartSummarySchema.shape,
    },
    async () => {
      try {
        const result = await viewCart(user.id);
        return toToolSuccess(result as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'preview_order',
    {
      title: 'Preview Order',
      description:
        'Re-validates safety & open status and returns an expiring, single-use confirmation_id tied to this user and exact cart hash. Must be shown to user before place_order.',
      inputSchema: PreviewOrderInputShape,
      outputSchema: PreviewOrderOutputShape,
    },
    async () => {
      try {
        const result = await previewOrder(user.id);
        return toToolSuccess(result as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'place_order',
    {
      title: 'Place Order',
      description:
        'Places the order using a valid, unexpired, single-use confirmation_id from preview_order. Fails if cart changed, confirmation expired/reused, restaurant closed, safety violated, or total > ₹2,000 without second confirmation.',
      inputSchema: PlaceOrderInputShape,
      outputSchema: OrderSchema.shape,
    },
    async (args) => {
      try {
        const order = await placeOrder(user.id, {
          confirmationId: args.confirmation_id,
        });
        return toToolSuccess(serializeOrder(order) as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'track_order',
    {
      title: 'Track Order',
      description: 'Returns the live order status timeline (PLACED > ACCEPTED > PREPARING > OUT_FOR_DELIVERY > DELIVERED or CANCELLED).',
      inputSchema: TrackOrderInputShape,
      outputSchema: OrderSchema.shape,
    },
    async (args) => {
      try {
        const order = await trackOrder(user.id, args.order_id);
        return toToolSuccess(serializeOrder(order) as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  server.registerTool(
    'cancel_order',
    {
      title: 'Cancel Order',
      description: 'Cancels an order if it has not yet gone out for delivery or been delivered.',
      inputSchema: CancelOrderInputShape,
      outputSchema: OrderSchema.shape,
    },
    async (args) => {
      try {
        const order = await cancelOrder(user.id, args.order_id);
        return toToolSuccess(serializeOrder(order) as unknown as Record<string, unknown>);
      } catch (err) {
        return toToolError(err);
      }
    }
  );

  return server;
}

export async function handleMcpHttpRequest(req: Request, res: Response): Promise<void> {
  // Authenticate via Bearer token
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Missing Bearer token in Authorization header.' },
      id: null,
    });
    return;
  }

  let user: UserRecord | null = null;
  try {
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    user = await getRepository().findUserById(payload.sub);
  } catch {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Invalid or expired Bearer token.' },
      id: null,
    });
    return;
  }

  if (!user) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'User for Bearer token not found.' },
      id: null,
    });
    return;
  }

  // Stateless Streamable HTTP MCP transport: each request creates a fresh
  // McpServer scoped strictly to the authenticated user.
  if (req.method === 'GET' || req.method === 'DELETE') {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed on stateless MCP endpoint. Use POST.' },
      id: null,
    });
    return;
  }

  const server = createTwiggyMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[mcp] error handling request:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error.' },
        id: null,
      });
    }
  }
}
