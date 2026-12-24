'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '@/lib/api';
import type { CartSummary, UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  cart: CartSummary | null;
  loading: boolean;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addDishToCart: (dishId: string, quantity?: number) => Promise<CartSummary>;
  setCartDirect: (cart: CartSummary) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCart = useCallback(async (overrideToken?: string | null) => {
    const t = overrideToken ?? getStoredToken();
    if (!t) {
      setCart(null);
      return;
    }
    try {
      const c = await apiFetch<CartSummary>('/api/cart', { token: t });
      setCart(c);
    } catch {
      // ignore if unauth
    }
  }, []);

  const refreshProfile = useCallback(async (overrideToken?: string | null) => {
    const t = overrideToken ?? getStoredToken();
    if (!t) {
      setUser(null);
      setCart(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', { token: t });
      setUser(res.user);
      setStoredAuth(t, res.user);
      await refreshCart(t);
    } catch {
      clearStoredAuth();
      setToken(null);
      setUser(null);
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    const t = getStoredToken();
    const u = getStoredUser<UserProfile>();
    setToken(t);
    if (u) setUser(u);
    if (t) {
      void refreshProfile(t);
    } else {
      setLoading(false);
    }
  }, [refreshProfile]);

  const setSession = useCallback(
    (newToken: string, newUser: UserProfile) => {
      setStoredAuth(newToken, newUser);
      setToken(newToken);
      setUser(newUser);
      void refreshCart(newToken);
    },
    [refreshCart]
  );

  const logout = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setCart(null);
  }, []);

  const addDishToCart = useCallback(async (dishId: string, quantity = 1) => {
    const updated = await apiFetch<CartSummary>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id: dishId, quantity }),
    });
    setCart(updated);
    return updated;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        cart,
        loading,
        setSession,
        logout,
        refreshProfile: () => refreshProfile(),
        refreshCart: () => refreshCart(),
        addDishToCart,
        setCartDirect: setCart,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
