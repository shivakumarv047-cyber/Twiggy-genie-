import { getCityCoords } from '../db/dataset.js';
import type { RestaurantRecord, UserRecord } from '../db/types.js';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function getUserCoords(user: Pick<UserRecord, 'city' | 'lat' | 'lng'>): { lat: number; lng: number } {
  if (typeof user.lat === 'number' && typeof user.lng === 'number') {
    return { lat: user.lat, lng: user.lng };
  }
  return getCityCoords(user.city);
}

/**
 * Travel time based on straight-line distance adjusted by urban routing factor (1.3x)
 * and average city courier speed (~18 km/h => ~3.33 min/km, min 6 min).
 */
export function calculateTravelMinutes(
  restaurant: Pick<RestaurantRecord, 'lat' | 'lng'>,
  userCoords: { lat: number; lng: number }
): { distanceKm: number; travelMinutes: number } {
  const straightKm = haversineKm(restaurant.lat, restaurant.lng, userCoords.lat, userCoords.lng);
  const roadKm = straightKm * 1.3;
  const travelMinutes = Math.max(6, Math.min(45, Math.round(roadKm * 3.2)));
  return {
    distanceKm: Number(roadKm.toFixed(1)),
    travelMinutes,
  };
}

export function calculateEtaMinutes(
  prepMinutes: number,
  restaurant: Pick<RestaurantRecord, 'lat' | 'lng'>,
  userCoords: { lat: number; lng: number }
): { etaMinutes: number; prepMinutes: number; travelMinutes: number; distanceKm: number } {
  const { distanceKm, travelMinutes } = calculateTravelMinutes(restaurant, userCoords);
  return {
    etaMinutes: prepMinutes + travelMinutes,
    prepMinutes,
    travelMinutes,
    distanceKm,
  };
}
