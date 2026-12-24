import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getCityCoords } from '../db/dataset.js';
import { getRepository } from '../db/index.js';
import type { Diet, PublicUser, UserRecord } from '../db/types.js';
import { AppError } from './errors.js';
import { normalizeAllergens } from './safety.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  isEvalUser?: boolean;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return timingSafeEqual(derived, keyBuf);
}

export function signToken(user: Pick<UserRecord, 'id' | 'email' | 'isEvalUser'>): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    isEvalUser: user.isEvalUser,
  };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyToken(token: string): AuthTokenPayload {
  try {
    return jwt.verify(token, config.jwtSecret) as AuthTokenPayload;
  } catch {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired bearer token.', 401);
  }
}

export function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash: _pw, ...pub } = user;
  return pub;
}

export async function signup(input: {
  email: string;
  name: string;
  password: string;
  city: string;
  address?: string;
  diet?: Diet;
  allergens?: string[];
  defaultBudget?: number;
}): Promise<{ token: string; user: PublicUser }> {
  const repo = getRepository();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await repo.findUserByEmail(normalizedEmail);
  if (existing) {
    throw new AppError('EMAIL_EXISTS', 'An account with this email already exists.', 409);
  }
  const coords = getCityCoords(input.city);
  const user = await repo.createUser({
    email: normalizedEmail,
    name: input.name.trim(),
    passwordHash: hashPassword(input.password),
    city: input.city.trim(),
    address: input.address?.trim() ?? `${input.city.trim()} Central`,
    lat: coords.lat,
    lng: coords.lng,
    diet: input.diet ?? 'veg',
    allergens: normalizeAllergens(input.allergens ?? []),
    defaultBudget: input.defaultBudget ?? 500,
    isEvalUser: false,
  });
  return { token: signToken(user), user: toPublicUser(user) };
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  const repo = getRepository();
  const user = await repo.findUserByEmail(input.email);
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError('INVALID_CREDENTIALS', 'Incorrect email or password.', 401);
  }
  return { token: signToken(user), user: toPublicUser(user) };
}

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await getRepository().findUserById(userId);
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  return toPublicUser(user);
}

export async function updateProfile(
  userId: string,
  patch: Partial<{
    name: string;
    address: string;
    city: string;
    lat: number | null;
    lng: number | null;
    diet: Diet;
    allergens: string[];
    defaultBudget: number;
  }>
): Promise<PublicUser> {
  const repo = getRepository();
  const current = await repo.findUserById(userId);
  if (!current) throw new AppError('NOT_FOUND', 'User not found.', 404);

  let lat = patch.lat;
  let lng = patch.lng;
  if (patch.city && patch.city !== current.city && patch.lat === undefined && patch.lng === undefined) {
    const coords = getCityCoords(patch.city);
    lat = coords.lat;
    lng = coords.lng;
  }

  const updated = await repo.updateUser(userId, {
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.address !== undefined ? { address: patch.address.trim() } : {}),
    ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
    ...(lat !== undefined ? { lat } : {}),
    ...(lng !== undefined ? { lng } : {}),
    ...(patch.diet !== undefined ? { diet: patch.diet } : {}),
    ...(patch.allergens !== undefined ? { allergens: normalizeAllergens(patch.allergens) } : {}),
    ...(patch.defaultBudget !== undefined ? { defaultBudget: patch.defaultBudget } : {}),
  });
  return toPublicUser(updated);
}

export async function createEvalUserAndToken(input: {
  diet: Diet;
  allergens?: string[];
  city: string;
  budget?: number;
}): Promise<{ token: string; user: PublicUser }> {
  const repo = getRepository();
  const id = randomUUID().slice(0, 8);
  const coords = getCityCoords(input.city);
  const user = await repo.createUser({
    email: `eval-${id}@twiggy-genie.local`,
    name: `Eval User ${id}`,
    passwordHash: hashPassword(randomBytes(24).toString('hex')),
    city: input.city.trim(),
    address: `Eval Address, ${input.city.trim()}`,
    lat: coords.lat,
    lng: coords.lng,
    diet: input.diet,
    allergens: normalizeAllergens(input.allergens ?? []),
    defaultBudget: input.budget ?? 500,
    isEvalUser: true,
  });
  return { token: signToken(user), user: toPublicUser(user) };
}
