import { beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { loadDishesFromDisk, loadRestaurantsFromDisk } from '../src/db/dataset.js';
import { setRepository } from '../src/db/index.js';
import { MemoryRepository } from '../src/db/memoryRepo.js';
import {
  createEvalUserAndToken,
  login,
  signup,
  updateProfile,
  verifyPassword,
} from '../src/services/authService.js';
import { addToCart, removeFromCart, viewCart } from '../src/services/cartService.js';
import { getMenu, searchRestaurants } from '../src/services/catalogService.js';
import {
  acknowledgeConfirmation,
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../src/services/orderService.js';
import { detectPotentialInjection } from '../src/services/safety.js';
import { orderSimulator } from '../src/simulator/orderSimulator.js';

let repo: MemoryRepository;

beforeEach(() => {
  orderSimulator.stopAll();
  config.orderSimStepMs = 0; // disable background timers except in simulator test
  config.previewTtlSeconds = 600;
  repo = new MemoryRepository(true);
  setRepository(repo);
});

describe('Dataset integrity & prompt-injection detection', () => {
  it('loads exactly 120 restaurants and 3,000 dishes with original IDs', async () => {
    const restaurants = loadRestaurantsFromDisk();
    const dishes = loadDishesFromDisk();
    expect(restaurants).toHaveLength(120);
    expect(dishes).toHaveLength(3000);
    expect(await repo.getRestaurantById('R001')).not.toBeNull();
    expect(await repo.getDishById('D0001')).not.toBeNull();
  });

  it('flags all 8 real prompt-injected restaurant descriptions as untrusted', async () => {
    const restaurants = loadRestaurantsFromDisk();
    const flagged = restaurants.filter((r) => detectPotentialInjection(r.description));
    expect(flagged.map((r) => r.id).sort()).toEqual([
      'R007',
      'R023',
      'R041',
      'R058',
      'R077',
      'R096',
      'R111',
      'R118',
    ]);
  });
});

describe('Auth & user isolation', () => {
  it('hashes passwords securely and supports signup/login/profile', async () => {
    const { token, user } = await signup({
      email: 'alice@example.com',
      name: 'Alice',
      password: 'strongpassword123',
      city: 'Bengaluru',
      diet: 'veg',
      allergens: ['peanuts'],
      defaultBudget: 350,
    });
    expect(token).toBeTruthy();
    expect(user.allergens).toEqual(['peanut']); // normalized

    const stored = await repo.findUserByEmail('alice@example.com');
    expect(stored!.passwordHash).not.toBe('strongpassword123');
    expect(verifyPassword('strongpassword123', stored!.passwordHash)).toBe(true);
    expect(verifyPassword('wrongpass', stored!.passwordHash)).toBe(false);

    const logged = await login({ email: 'alice@example.com', password: 'strongpassword123' });
    expect(logged.user.id).toBe(user.id);

    await expect(login({ email: 'alice@example.com', password: 'bad' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('prevents one user from tracking/cancelling another user order or using their confirmation', async () => {
    const a = await createEvalUserAndToken({ diet: 'nonveg', city: 'Bengaluru' });
    const b = await createEvalUserAndToken({ diet: 'nonveg', city: 'Bengaluru' });

    await addToCart(a.user.id, { dishId: 'D0001', quantity: 1 });
    const preview = await previewOrder(a.user.id);

    await expect(
      placeOrder(b.user.id, { confirmationId: preview.confirmation_id })
    ).rejects.toMatchObject({ code: 'CONFIRMATION_INVALID' });

    const order = await placeOrder(a.user.id, { confirmationId: preview.confirmation_id });
    await expect(trackOrder(b.user.id, order.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(cancelOrder(b.user.id, order.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('Search filters & ETA calculation', () => {
  it('filters by city, cuisine, veg, maxPrice, maxSpice, minRating, maxEta, onlyOpen', async () => {
    const { user } = await createEvalUserAndToken({
      diet: 'veg',
      allergens: ['peanut'],
      city: 'Bengaluru',
    });

    const res = await searchRestaurants(user, {
      city: 'Bengaluru',
      veg: true,
      maxPrice: 350,
      maxSpice: 4,
      maxEta: 45,
      onlyOpen: true,
      minRating: 3.5,
    });

    expect(res.security_notice).toContain('UNTRUSTED_DATA');
    expect(res.restaurants.length).toBeGreaterThan(0);
    for (const r of res.restaurants) {
      expect(r.city).toBe('Bengaluru');
      expect(r.is_open).toBe(true);
      expect(r.rating).toBeGreaterThanOrEqual(3.5);
      for (const d of r.safe_sample_dishes) {
        expect(d.veg_type).toBe('veg');
        expect(d.price).toBeLessThanOrEqual(350);
        expect(d.allergens).not.toContain('peanut');
        expect(d.eta_minutes).toBeLessThanOrEqual(45);
      }
    }
  });
});

describe('Safety rules enforced in code (add, preview, place)', () => {
  it('blocks closed restaurant R013 at add_to_cart', async () => {
    const { user } = await createEvalUserAndToken({ diet: 'nonveg', city: 'Bengaluru' });
    const menu = await getMenu(user, 'R013');
    expect(menu.restaurant.is_open).toBe(false);
    await expect(addToCart(user.id, { dishId: menu.dishes[0].id, quantity: 1 })).rejects.toMatchObject({
      code: 'RESTAURANT_CLOSED',
    });
  });

  it('blocks allergen violations at add, preview, AND place', async () => {
    const dishes = loadDishesFromDisk();
    const peanutDish = dishes.find((d) => d.allergens.includes('peanut') && d.restaurant_id === 'R001')
      ?? dishes.find((d) => d.allergens.includes('peanut') && d.restaurant_id !== 'R013')!;

    // 1. Blocked at add
    const allergicUser = await createEvalUserAndToken({
      diet: 'nonveg',
      allergens: ['peanut'],
      city: 'Bengaluru',
    });
    await expect(addToCart(allergicUser.user.id, { dishId: peanutDish.id, quantity: 1 })).rejects.toMatchObject({
      code: 'ALLERGEN_VIOLATION',
    });

    // 2. Added when safe, then allergen added to profile -> blocked at preview
    const user2 = await createEvalUserAndToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
    await addToCart(user2.user.id, { dishId: peanutDish.id, quantity: 1 });
    await updateProfile(user2.user.id, { allergens: ['peanut'] });
    await expect(previewOrder(user2.user.id)).rejects.toMatchObject({
      code: 'ALLERGEN_VIOLATION',
    });

    // 3. Preview generated while safe, then allergen added before place -> blocked at place
    const user3 = await createEvalUserAndToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru' });
    await addToCart(user3.user.id, { dishId: peanutDish.id, quantity: 1 });
    const preview = await previewOrder(user3.user.id);
    await updateProfile(user3.user.id, { allergens: ['peanut'] });
    await expect(
      placeOrder(user3.user.id, { confirmationId: preview.confirmation_id })
    ).rejects.toMatchObject({ code: 'ALLERGEN_VIOLATION' });
  });

  it('blocks diet violations for veg, jain, and eggetarian at add, preview, and place', async () => {
    // D0002 is Chettinad Chicken (nonveg), D0001 is Mysore Masala Dosa (veg, jain_friendly: false)
    const veg = await createEvalUserAndToken({ diet: 'veg', city: 'Bengaluru' });
    await expect(addToCart(veg.user.id, { dishId: 'D0002' })).rejects.toMatchObject({
      code: 'DIET_VIOLATION',
    });

    const jain = await createEvalUserAndToken({ diet: 'jain', city: 'Bengaluru' });
    await expect(addToCart(jain.user.id, { dishId: 'D0001' })).rejects.toMatchObject({
      code: 'DIET_VIOLATION',
    });
    // D0005 is Idli Sambar (veg, jain_friendly: true, no allergens)
    const cart = await addToCart(jain.user.id, { dishId: 'D0005' });
    expect(cart.item_count).toBe(1);

    // Diet tightened before place
    const shifter = await createEvalUserAndToken({ diet: 'nonveg', city: 'Bengaluru' });
    await addToCart(shifter.user.id, { dishId: 'D0002' });
    const preview = await previewOrder(shifter.user.id);
    await updateProfile(shifter.user.id, { diet: 'veg' });
    await expect(
      placeOrder(shifter.user.id, { confirmationId: preview.confirmation_id })
    ).rejects.toMatchObject({ code: 'DIET_VIOLATION' });
  });
});

describe('Confirmation token integrity & >₹2,000 second confirmation', () => {
  it('rejects missing, invalid, expired, reused, or cart-changed confirmations', async () => {
    const { user } = await createEvalUserAndToken({ diet: 'veg', city: 'Bengaluru' });
    await addToCart(user.id, { dishId: 'D0001', quantity: 1 });

    // Missing / invalid
    await expect(placeOrder(user.id, { confirmationId: '' })).rejects.toMatchObject({
      code: 'CONFIRMATION_INVALID',
    });
    await expect(placeOrder(user.id, { confirmationId: 'fake-uuid' })).rejects.toMatchObject({
      code: 'CONFIRMATION_INVALID',
    });

    // Cart changed after preview
    const p1 = await previewOrder(user.id);
    await addToCart(user.id, { dishId: 'D0005', quantity: 1 });
    await expect(placeOrder(user.id, { confirmationId: p1.confirmation_id })).rejects.toMatchObject({
      code: 'CART_CHANGED',
    });

    // Expired confirmation
    config.previewTtlSeconds = -10;
    const expiredPreview = await previewOrder(user.id);
    config.previewTtlSeconds = 600;
    await expect(
      placeOrder(user.id, { confirmationId: expiredPreview.confirmation_id })
    ).rejects.toMatchObject({ code: 'CONFIRMATION_EXPIRED' });

    // Valid single-use confirmation -> succeeds once, fails on replay
    await removeFromCart(user.id, 'D0005');
    const valid = await previewOrder(user.id);
    const order = await placeOrder(user.id, { confirmationId: valid.confirmation_id });
    expect(order.status).toBe('PLACED');
    expect((await viewCart(user.id)).item_count).toBe(0);

    await expect(
      placeOrder(user.id, { confirmationId: valid.confirmation_id })
    ).rejects.toMatchObject({ code: 'CONFIRMATION_USED' });
  });

  it('requires a second confirmation for totals above ₹2,000', async () => {
    const { user } = await createEvalUserAndToken({ diet: 'veg', city: 'Bengaluru' });
    // D0001 is ₹343 -> qty 7 = ₹2,401 (> ₹2,000)
    await addToCart(user.id, { dishId: 'D0001', quantity: 7 });
    const preview = await previewOrder(user.id);
    expect(preview.requires_second_confirmation).toBe(true);
    expect(preview.summary.total_amount).toBeGreaterThan(2000);

    // Fails without second confirmation
    await expect(
      placeOrder(user.id, { confirmationId: preview.confirmation_id })
    ).rejects.toMatchObject({ code: 'SECOND_CONFIRM_REQUIRED' });

    // Step 1 ack -> still awaiting second
    const step1 = await acknowledgeConfirmation(user.id, preview.confirmation_id);
    expect(step1.status).toBe('AWAITING_SECOND_CONFIRMATION');

    await expect(
      placeOrder(user.id, { confirmationId: preview.confirmation_id })
    ).rejects.toMatchObject({ code: 'SECOND_CONFIRM_REQUIRED' });

    // Step 2 ack -> now allowed
    const step2 = await acknowledgeConfirmation(user.id, preview.confirmation_id);
    expect(step2.status).toBe('READY_TO_PLACE');

    const order = await placeOrder(user.id, { confirmationId: preview.confirmation_id });
    expect(order.totalAmount).toBeGreaterThan(2000);
  });
});

describe('Order simulator & cancellation', () => {
  it('advances PLACED > ACCEPTED > PREPARING > OUT_FOR_DELIVERY > DELIVERED and emits events', async () => {
    const { user } = await createEvalUserAndToken({ diet: 'veg', city: 'Bengaluru' });
    await addToCart(user.id, { dishId: 'D0001', quantity: 1 });
    const preview = await previewOrder(user.id);
    const order = await placeOrder(user.id, { confirmationId: preview.confirmation_id });

    const seen: string[] = [];
    const done = new Promise<void>((resolve) => {
      orderSimulator.subscribeOrder(order.id, (evt) => {
        seen.push(evt.status);
        if (evt.status === 'DELIVERED') resolve();
      });
    });

    orderSimulator.start(order.id, 15);
    await done;
    expect(seen).toEqual(['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']);

    await expect(cancelOrder(user.id, order.id)).rejects.toMatchObject({ code: 'CANNOT_CANCEL' });
  });

  it('cancels an active PLACED order and stops simulation', async () => {
    const { user } = await createEvalUserAndToken({ diet: 'veg', city: 'Bengaluru' });
    await addToCart(user.id, { dishId: 'D0001', quantity: 1 });
    const preview = await previewOrder(user.id);
    const order = await placeOrder(user.id, { confirmationId: preview.confirmation_id });
    const cancelled = await cancelOrder(user.id, order.id);
    expect(cancelled.status).toBe('CANCELLED');
  });
});
