import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DishRecord, RestaurantRecord } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../prisma/data');

let cachedRestaurants: RestaurantRecord[] | null = null;
let cachedDishes: DishRecord[] | null = null;

export function loadRestaurantsFromDisk(): RestaurantRecord[] {
  if (!cachedRestaurants) {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'restaurants.json'), 'utf8');
    cachedRestaurants = JSON.parse(raw) as RestaurantRecord[];
  }
  return cachedRestaurants;
}

export function loadDishesFromDisk(): DishRecord[] {
  if (!cachedDishes) {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'dishes.json'), 'utf8');
    cachedDishes = JSON.parse(raw) as DishRecord[];
  }
  return cachedDishes;
}

/**
 * Representative default coordinates per city computed from the dataset's
 * 20 restaurants per city so distance-based ETA is grounded in real coords.
 */
export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Pune: { lat: 18.51159, lng: 73.87447 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
};

export const SUPPORTED_CITIES = Object.keys(CITY_COORDS);
export const ALLERGENS = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'] as const;
export const CUISINES = [
  'South Indian',
  'Chinese',
  'Biryani',
  'Street Food',
  'Healthy',
  'Desserts',
  'North Indian',
  'Seafood',
] as const;

export function getCityCoords(city: string): { lat: number; lng: number } {
  const match = Object.keys(CITY_COORDS).find((c) => c.toLowerCase() === city.trim().toLowerCase());
  return match ? CITY_COORDS[match] : CITY_COORDS.Bengaluru;
}
