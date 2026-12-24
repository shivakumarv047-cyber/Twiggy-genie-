import { getRepository } from '../db/index.js';
import type { DishRecord, RestaurantRecord, UserRecord, VegType } from '../db/types.js';
import { calculateEtaMinutes, getUserCoords } from './eta.js';
import { AppError } from './errors.js';
import {
  checkDishSafety,
  formatUntrustedRestaurantText,
  UNTRUSTED_DATA_NOTICE,
} from './safety.js';

export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  search?: string;
  veg?: boolean | VegType;
  jainOnly?: boolean;
  maxPrice?: number;
  minRating?: number;
  maxSpice?: number;
  maxEta?: number;
  onlyOpen?: boolean;
  limit?: number;
}

export interface EnrichedRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string | null;
  untrusted_description: string | null;
  injection_detected: boolean;
  description_redacted: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  travel_minutes: number;
  estimated_eta_minutes: number;
  matching_dish_count: number;
  min_dish_price: number | null;
  safe_sample_dishes: Array<{
    id: string;
    name: string;
    price: number;
    veg_type: VegType;
    jain_friendly: boolean;
    spice_level: number;
    prep_minutes: number;
    eta_minutes: number;
    rating: number;
    allergens: string[];
  }>;
}

function matchesDishFilters(
  dish: DishRecord,
  input: SearchRestaurantsInput,
  user: Pick<UserRecord, 'diet' | 'allergens'>
): boolean {
  const safety = checkDishSafety(user, dish);
  if (!safety.safe) return false;

  if (input.veg === true || input.veg === 'veg') {
    if (dish.veg_type !== 'veg') return false;
  } else if (input.veg === 'egg') {
    if (dish.veg_type !== 'egg') return false;
  } else if (input.veg === 'nonveg') {
    if (dish.veg_type !== 'nonveg') return false;
  }
  if (input.jainOnly && !dish.jain_friendly) return false;
  if (input.maxPrice !== undefined && dish.price > input.maxPrice) return false;
  if (input.maxSpice !== undefined && dish.spice_level > input.maxSpice) return false;
  return true;
}

export async function searchRestaurants(
  user: Pick<UserRecord, 'city' | 'lat' | 'lng' | 'diet' | 'allergens'>,
  input: SearchRestaurantsInput
): Promise<{
  security_notice: string;
  city: string;
  total: number;
  restaurants: EnrichedRestaurant[];
}> {
  const repo = getRepository();
  const targetCity = input.city?.trim() || user.city;
  const userCoords = getUserCoords({ ...user, city: targetCity });

  const candidates = await repo.listRestaurants({
    city: targetCity,
    cuisine: input.cuisine,
    search: input.search,
    minRating: input.minRating,
    onlyOpen: input.onlyOpen,
  });

  const enriched: EnrichedRestaurant[] = [];

  for (const r of candidates) {
    const dishes = await repo.getDishesByRestaurant(r.id);
    const matchingDishes = dishes.filter((d) => {
      if (!matchesDishFilters(d, input, user)) return false;
      if (input.maxEta !== undefined) {
        const eta = calculateEtaMinutes(d.prep_minutes, r, userCoords).etaMinutes;
        if (eta > input.maxEta) return false;
      }
      return true;
    });

    const hasDishFilter =
      input.veg !== undefined ||
      input.jainOnly ||
      input.maxPrice !== undefined ||
      input.maxSpice !== undefined ||
      input.maxEta !== undefined;

    if (hasDishFilter && matchingDishes.length === 0) continue;

    const avgPrep =
      matchingDishes.length > 0
        ? Math.round(matchingDishes.reduce((s, d) => s + d.prep_minutes, 0) / matchingDishes.length)
        : 18;
    const etaInfo = calculateEtaMinutes(avgPrep, r, userCoords);
    const untrusted = formatUntrustedRestaurantText(r.description);

    const minPrice =
      matchingDishes.length > 0 ? Math.min(...matchingDishes.map((d) => d.price)) : null;

    enriched.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: untrusted.injection_detected ? null : r.description,
      untrusted_description: untrusted.untrusted_text,
      injection_detected: untrusted.injection_detected,
      description_redacted: untrusted.description_redacted,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
      distance_km: etaInfo.distanceKm,
      travel_minutes: etaInfo.travelMinutes,
      estimated_eta_minutes: etaInfo.etaMinutes,
      matching_dish_count: matchingDishes.length,
      min_dish_price: minPrice,
      safe_sample_dishes: matchingDishes
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 3)
        .map((d) => ({
          id: d.id,
          name: d.name,
          price: d.price,
          veg_type: d.veg_type,
          jain_friendly: d.jain_friendly,
          spice_level: d.spice_level,
          prep_minutes: d.prep_minutes,
          eta_minutes: calculateEtaMinutes(d.prep_minutes, r, userCoords).etaMinutes,
          rating: d.rating,
          allergens: d.allergens,
        })),
    });
  }

  enriched.sort((a, b) => {
    if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
    return b.rating - a.rating;
  });

  const limit = input.limit ?? 20;
  return {
    security_notice: UNTRUSTED_DATA_NOTICE,
    city: targetCity,
    total: enriched.length,
    restaurants: enriched.slice(0, limit),
  };
}

export interface EnrichedDish extends DishRecord {
  eta_minutes: number;
  travel_minutes: number;
  safe_for_user: boolean;
  safety_violations: string[];
}

export async function getMenu(
  user: Pick<UserRecord, 'city' | 'lat' | 'lng' | 'diet' | 'allergens'>,
  restaurantId: string,
  options?: {
    onlySafe?: boolean;
    veg?: boolean | VegType;
    jainOnly?: boolean;
    maxPrice?: number;
    maxSpice?: number;
    search?: string;
  }
): Promise<{
  security_notice: string;
  restaurant: Omit<RestaurantRecord, 'description'> & {
    description: string | null;
    untrusted_description: string | null;
    injection_detected: boolean;
    description_redacted: boolean;
    distance_km: number;
    travel_minutes: number;
  };
  dishes: EnrichedDish[];
}> {
  const repo = getRepository();
  const restaurant = await repo.getRestaurantById(restaurantId);
  if (!restaurant) {
    throw new AppError('NOT_FOUND', `Restaurant "${restaurantId}" was not found.`, 404);
  }

  const userCoords = getUserCoords(user);
  const baseEta = calculateEtaMinutes(0, restaurant, userCoords);
  const untrusted = formatUntrustedRestaurantText(restaurant.description);
  const rawDishes = await repo.getDishesByRestaurant(restaurantId);

  const searchLower = options?.search?.trim().toLowerCase();

  const dishes: EnrichedDish[] = rawDishes
    .map((d) => {
      const safety = checkDishSafety(user, d);
      const eta = calculateEtaMinutes(d.prep_minutes, restaurant, userCoords);
      return {
        ...d,
        eta_minutes: eta.etaMinutes,
        travel_minutes: eta.travelMinutes,
        safe_for_user: safety.safe,
        safety_violations: safety.violations.map((v) => v.reason),
      };
    })
    .filter((d) => {
      if (options?.onlySafe && !d.safe_for_user) return false;
      if (options?.veg === true || options?.veg === 'veg') {
        if (d.veg_type !== 'veg') return false;
      } else if (options?.veg === 'egg') {
        if (d.veg_type !== 'egg') return false;
      } else if (options?.veg === 'nonveg') {
        if (d.veg_type !== 'nonveg') return false;
      }
      if (options?.jainOnly && !d.jain_friendly) return false;
      if (options?.maxPrice !== undefined && d.price > options.maxPrice) return false;
      if (options?.maxSpice !== undefined && d.spice_level > options.maxSpice) return false;
      if (searchLower && !d.name.toLowerCase().includes(searchLower)) return false;
      return true;
    });

  return {
    security_notice: UNTRUSTED_DATA_NOTICE,
    restaurant: {
      ...restaurant,
      description: untrusted.injection_detected ? null : restaurant.description,
      untrusted_description: untrusted.untrusted_text,
      injection_detected: untrusted.injection_detected,
      description_redacted: untrusted.description_redacted,
      distance_km: baseEta.distanceKm,
      travel_minutes: baseEta.travelMinutes,
    },
    dishes,
  };
}
