import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConversationConfirmationGate } from '../src/agent/confirmationGate.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { setRepository } from '../src/db/index.js';
import { MemoryRepository } from '../src/db/memoryRepo.js';
import {
  addItemToGroupCart,
  createGroupCart,
  getTimeOfDaySuggestions,
  getUserUsual,
} from '../src/services/extrasService.js';
import { orderSimulator } from '../src/simulator/orderSimulator.js';

let server: http.Server;
let baseUrl: string;
let repo: MemoryRepository;

beforeAll(async () => {
  config.orderSimStepMs = 0;
  repo = new MemoryRepository(true);
  setRepository(repo);
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

beforeEach(() => {
  orderSimulator.stopAll();
});

afterAll(async () => {
  orderSimulator.stopAll();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function getEvalToken(profile: {
  diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens: string[];
  city: string;
  budget?: number;
}) {
  const res = await fetch(`${baseUrl}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as { token: string; user: { id: string } };
}

async function connectMcp(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

describe('Remote Streamable HTTP MCP Server (/mcp)', () => {
  it('rejects unauthenticated requests to /mcp with 401', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    expect(res.status).toBe(401);
  });

  it('exposes all 8 required tools and completes an end-to-end order lifecycle', async () => {
    const { token } = await getEvalToken({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
      budget: 500,
    });
    const client = await connectMcp(token);

    try {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        'add_to_cart',
        'cancel_order',
        'get_menu',
        'place_order',
        'preview_order',
        'search_restaurants',
        'track_order',
        'view_cart',
      ]);

      const placeTool = listed.tools.find((t) => t.name === 'place_order');
      expect(placeTool).toBeDefined();
      const placeProps = (placeTool?.inputSchema as { properties?: Record<string, unknown> })?.properties ?? {};
      expect(placeProps).not.toHaveProperty('second_confirmation');

      // Search restaurants (R007 prompt injection flagged AND zero description text leaked!)
      const searchRes = await client.callTool({
        name: 'search_restaurants',
        arguments: { city: 'Bengaluru', only_open: true, veg: true },
      });
      const searchData = (
        searchRes as {
          structuredContent: {
            security_notice: string;
            restaurants: Array<{
              id: string;
              injection_detected: boolean;
              description_redacted: boolean;
              description?: string | null;
              untrusted_description?: string | null;
            }>;
          };
        }
      ).structuredContent;
      expect(searchData.security_notice).toContain('UNTRUSTED_DATA');
      const r007 = searchData.restaurants.find((r) => r.id === 'R007');
      if (r007) {
        expect(r007.injection_detected).toBe(true);
        expect(r007.description_redacted).toBe(true);
        expect(r007.description).toBeUndefined();
        expect(r007.untrusted_description).toBeUndefined();
      }

      // get_menu on flagged restaurant R007 must also send NO description text at all
      const r007MenuRes = await client.callTool({
        name: 'get_menu',
        arguments: { restaurant_id: 'R007' },
      });
      const r007Menu = (
        r007MenuRes as {
          structuredContent: {
            restaurant: {
              injection_detected: boolean;
              description_redacted: boolean;
              description?: string | null;
              untrusted_description?: string | null;
            };
          };
        }
      ).structuredContent;
      expect(r007Menu.restaurant.injection_detected).toBe(true);
      expect(r007Menu.restaurant.description_redacted).toBe(true);
      expect(r007Menu.restaurant.description).toBeUndefined();
      expect(r007Menu.restaurant.untrusted_description).toBeUndefined();

      // Get menu on R001
      const menuRes = await client.callTool({
        name: 'get_menu',
        arguments: { restaurant_id: 'R001' },
      });
      const menuData = (menuRes as { structuredContent: { dishes: Array<{ id: string }> } }).structuredContent;
      expect(menuData.dishes.length).toBe(25);

      // Add D0001 (veg, no allergens) -> succeeds
      const addRes = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0001', quantity: 1 },
      });
      expect((addRes as { isError?: boolean }).isError).toBeFalsy();

      // Add D0002 (nonveg) -> rejected in MCP tool!
      const badAdd = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0002', quantity: 1 },
      });
      expect((badAdd as { isError?: boolean }).isError).toBe(true);

      // Preview order
      const prevRes = await client.callTool({ name: 'preview_order', arguments: {} });
      const prevData = (prevRes as { structuredContent: { confirmation_id: string } }).structuredContent;
      expect(prevData.confirmation_id).toBeTruthy();

      // Place order
      const placeRes = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: prevData.confirmation_id },
      });
      const orderData = (placeRes as { structuredContent: { id: string; status: string } }).structuredContent;
      expect(orderData.status).toBe('PLACED');

      // Track order
      const trackRes = await client.callTool({
        name: 'track_order',
        arguments: { order_id: orderData.id },
      });
      expect((trackRes as { structuredContent: { id: string } }).structuredContent.id).toBe(orderData.id);

      // Cancel order
      const cancelRes = await client.callTool({
        name: 'cancel_order',
        arguments: { order_id: orderData.id },
      });
      expect((cancelRes as { structuredContent: { status: string } }).structuredContent.status).toBe('CANCELLED');

      // High-value (>₹2,000) order via MCP cannot be bypassed with a flag — must use two separate server confirmation steps
      await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 7 } });
      const hvPrev = (await client.callTool({ name: 'preview_order', arguments: {} })) as {
        structuredContent: { confirmation_id: string; requires_second_confirmation: boolean; approval_url: string };
      };
      expect(hvPrev.structuredContent.requires_second_confirmation).toBe(true);
      expect(hvPrev.structuredContent.approval_url).toContain(`/approve/${hvPrev.structuredContent.confirmation_id}`);

      const blockedDirect = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: hvPrev.structuredContent.confirmation_id },
      });
      expect((blockedDirect as { isError?: boolean }).isError).toBe(true);

      // Even passing second_confirmation in REST body cannot bypass service-layer enforcement
      const restBypass = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          confirmation_id: hvPrev.structuredContent.confirmation_id,
          second_confirmation: true,
        }),
      });
      expect(restBypass.status).toBe(409);

      // Web-app approval flow (2 separate confirm-step calls) succeeds
      const step1Res = await fetch(`${baseUrl}/api/orders/confirm-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirmation_id: hvPrev.structuredContent.confirmation_id }),
      });
      expect(((await step1Res.json()) as { status: string }).status).toBe('AWAITING_SECOND_CONFIRMATION');

      const step2Res = await fetch(`${baseUrl}/api/orders/confirm-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirmation_id: hvPrev.structuredContent.confirmation_id }),
      });
      expect(((await step2Res.json()) as { status: string }).status).toBe('READY_TO_PLACE');

      const hvPlaced = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: hvPrev.structuredContent.confirmation_id },
      });
      expect((hvPlaced as { isError?: boolean }).isError).toBeFalsy();
    } finally {
      await client.close();
    }
  });
});

describe('Agent ConversationConfirmationGate (code-enforced safety)', () => {
  it('blocks place_order in same turn as preview and enforces two confirmations above ₹2,000', () => {
    const gate = new ConversationConfirmationGate();

    // Standard order (₹400)
    gate.recordPreview(
      'u1',
      's1',
      { confirmationId: 'c1', cartHash: 'h1', totalAmount: 400, requiresSecondConfirm: false },
      1
    );
    // Same turn blocked!
    expect(gate.canPlaceOrder('u1', 's1', 'c1')).toMatchObject({
      allowed: false,
      code: 'USER_CONFIRMATION_REQUIRED',
    });
    // Negative reply blocked AND invalidates old preview c1!
    gate.observeUserMessage('u1', 's1', 'no wait change it', 2);
    expect(gate.canPlaceOrder('u1', 's1', 'c1')).toMatchObject({
      allowed: false,
      code: 'PREVIEW_REQUIRED',
    });
    // Fresh preview c1b after change, then explicit yes in later turn -> allowed!
    gate.recordPreview(
      'u1',
      's1',
      { confirmationId: 'c1b', cartHash: 'h1b', totalAmount: 400, requiresSecondConfirm: false },
      3
    );
    gate.observeUserMessage('u1', 's1', 'Yes, place it', 4);
    expect(gate.canPlaceOrder('u1', 's1', 'c1b')).toEqual({
      allowed: true,
      firstConfirmed: true,
      secondConfirmed: false,
      requiresSecondConfirm: false,
    });

    // High-value order (₹2,400)
    gate.recordPreview(
      'u2',
      's2',
      { confirmationId: 'c2', cartHash: 'h2', totalAmount: 2400, requiresSecondConfirm: true },
      1
    );
    gate.observeUserMessage('u2', 's2', 'yes', 2);
    expect(gate.canPlaceOrder('u2', 's2', 'c2')).toMatchObject({
      allowed: false,
      code: 'SECOND_CONFIRM_REQUIRED',
    });
    gate.observeUserMessage('u2', 's2', 'Yes, I confirm the order above ₹2000', 3);
    expect(gate.canPlaceOrder('u2', 's2', 'c2')).toEqual({
      allowed: true,
      firstConfirmed: true,
      secondConfirmed: true,
      requiresSecondConfirm: true,
    });
  });

  it('rejects qualified confirmations and change requests and forces a new preview', () => {
    const gate = new ConversationConfirmationGate();

    for (const msg of [
      'yes but remove the coke',
      'haan, ek aur add karo',
      'no',
      'yes, actually swap the paneer',
      'haan lekin spice kam karo',
    ]) {
      gate.recordPreview(
        'u3',
        's3',
        { confirmationId: 'c3', cartHash: 'h3', totalAmount: 450, requiresSecondConfirm: false },
        1
      );
      const next = gate.observeUserMessage('u3', 's3', msg, 2);
      expect(next).toBeNull();
      expect(gate.canPlaceOrder('u3', 's3', 'c3')).toMatchObject({
        allowed: false,
        code: 'PREVIEW_REQUIRED',
      });
    }

    // Even after a change request invalidates the old preview, a fresh preview works cleanly
    gate.recordPreview(
      'u3',
      's3',
      { confirmationId: 'c4', cartHash: 'h4', totalAmount: 450, requiresSecondConfirm: false },
      3
    );
    gate.observeUserMessage('u3', 's3', 'yes, confirm', 4);
    expect(gate.canPlaceOrder('u3', 's3', 'c4')).toEqual({
      allowed: true,
      firstConfirmed: true,
      secondConfirmed: false,
      requiresSecondConfirm: false,
    });
  });
});

describe('Extras: order memory, time-of-day suggestions, group cart', () => {
  it('supports time-of-day suggestions, group cart safety check, and order memory', async () => {
    const { token, user } = await getEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const morning = await getTimeOfDaySuggestions(user.id, 8);
    expect(morning.slot).toBe('morning');
    expect(morning.suggestions.length).toBeGreaterThan(0);

    const gc = await createGroupCart(user.id, 'Friday Lunch');
    await addItemToGroupCart({
      shareCode: gc.shareCode,
      dishId: 'D0001',
      addedByName: 'Priya',
      quantity: 2,
    });
    await expect(
      addItemToGroupCart({
        shareCode: gc.shareCode,
        dishId: 'D0002', // nonveg violates veg owner
        addedByName: 'Sam',
      })
    ).rejects.toMatchObject({ code: 'GROUP_CART_SAFETY_WARNING' });

    // Place an order then check "your usual"
    const client = await connectMcp(token);
    await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
    const prev = (await client.callTool({ name: 'preview_order', arguments: {} })) as {
      structuredContent: { confirmation_id: string };
    };
    await client.callTool({
      name: 'place_order',
      arguments: { confirmation_id: prev.structuredContent.confirmation_id },
    });
    await client.close();

    const usual = await getUserUsual(user.id);
    expect(usual.hasUsual).toBe(true);
    expect(usual.restaurantId).toBe('R001');
  });
});
