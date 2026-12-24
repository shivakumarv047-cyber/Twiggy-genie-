import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import { getCityCoords } from '../db/dataset.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { getMenu, searchRestaurants } from '../services/catalogService.js';

const VegQuerySchema = z.enum(['veg', 'egg', 'nonveg', 'true', 'false']).optional();

function parseVeg(val?: string) {
  if (val === 'true' || val === 'veg') return 'veg' as const;
  if (val === 'egg') return 'egg' as const;
  if (val === 'nonveg') return 'nonveg' as const;
  return undefined;
}

function getGuestUserContext(city?: string) {
  const chosenCity = city?.trim() || 'Bengaluru';
  const coords = getCityCoords(chosenCity);
  return {
    city: chosenCity,
    lat: coords.lat,
    lng: coords.lng,
    diet: 'nonveg' as const,
    allergens: [] as string[],
  };
}

export async function handleSearchRestaurants(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const q = req.query;
    const vegParsed = VegQuerySchema.parse(typeof q.veg === 'string' ? q.veg : undefined);
    const userCtx = req.user ?? getGuestUserContext(typeof q.city === 'string' ? q.city : undefined);

    const result = await searchRestaurants(userCtx, {
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      search: typeof q.search === 'string' ? q.search : undefined,
      veg: parseVeg(vegParsed),
      jainOnly: q.jain_only === 'true',
      maxPrice: q.max_price ? Number(q.max_price) : undefined,
      minRating: q.min_rating ? Number(q.min_rating) : undefined,
      maxSpice: q.max_spice !== undefined && q.max_spice !== '' ? Number(q.max_spice) : undefined,
      maxEta: q.max_eta ? Number(q.max_eta) : undefined,
      onlyOpen: q.only_open === 'true',
      limit: q.limit ? Math.min(120, Math.max(1, Number(q.limit))) : 60,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetMenu(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const q = req.query;
    const restaurantId = String(req.params.id);
    const vegParsed = VegQuerySchema.parse(typeof q.veg === 'string' ? q.veg : undefined);
    const userCtx = req.user ?? getGuestUserContext();

    const result = await getMenu(userCtx, restaurantId, {
      onlySafe: q.only_safe === 'true',
      veg: parseVeg(vegParsed),
      jainOnly: q.jain_only === 'true',
      maxPrice: q.max_price ? Number(q.max_price) : undefined,
      maxSpice: q.max_spice !== undefined && q.max_spice !== '' ? Number(q.max_spice) : undefined,
      search: typeof q.search === 'string' ? q.search : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
