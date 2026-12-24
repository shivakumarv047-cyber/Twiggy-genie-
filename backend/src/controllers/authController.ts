import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ALLERGENS, CUISINES, SUPPORTED_CITIES } from '../db/dataset.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import {
  createEvalUserAndToken,
  getProfile,
  login,
  signup,
  updateProfile,
} from '../services/authService.js';

const DietSchema = z.enum(['veg', 'jain', 'eggetarian', 'nonveg']);

const SignupSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80),
  password: z.string().min(6).max(128),
  city: z.string().min(2).max(60),
  address: z.string().max(240).optional(),
  diet: DietSchema.optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().int().min(50).max(50000).optional(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  address: z.string().max(240).optional(),
  city: z.string().min(2).max(60).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: DietSchema.optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().int().min(50).max(50000).optional(),
});

const EvalTokenSchema = z.object({
  diet: DietSchema,
  allergens: z.array(z.string()).default([]),
  city: z.string().min(2).max(60),
  budget: z.number().int().min(50).max(50000).optional(),
});

export async function handleSignup(req: Request, res: Response, next: NextFunction) {
  try {
    const input = SignupSchema.parse(req.body);
    const result = await signup(input);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const input = LoginSchema.parse(req.body);
    const result = await login(input);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const profile = await getProfile(req.user!.id);
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const patch = UpdateProfileSchema.parse(req.body);
    const profile = await updateProfile(req.user!.id, patch);
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
}

export async function handleEvalToken(req: Request, res: Response, next: NextFunction) {
  try {
    const input = EvalTokenSchema.parse(req.body);
    const result = await createEvalUserAndToken(input);
    res.status(201).json({ token: result.token, user: result.user });
  } catch (err) {
    next(err);
  }
}

export function handleMeta(_req: Request, res: Response) {
  res.json({
    cities: SUPPORTED_CITIES,
    cuisines: CUISINES,
    allergens: ALLERGENS,
    diets: ['veg', 'jain', 'eggetarian', 'nonveg'],
  });
}
