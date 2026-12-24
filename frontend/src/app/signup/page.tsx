'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { GenieMascot } from '@/components/GenieMascot';
import { ALLERGENS, CITIES, DIETS, apiFetch } from '@/lib/api';
import type { Diet, UserProfile } from '@/lib/types';

export default function SignupPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState<string>('Bengaluru');
  const [address, setAddress] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState(400);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          city,
          address: address || `${city} Central`,
          diet,
          allergens,
          defaultBudget: Number(defaultBudget),
        }),
      });
      setSession(res.token, res.user);
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-xl py-8"
    >
      <div className="glass-card rounded-3xl p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <GenieMascot size={62} mood="happy" className="mx-auto" />
          <h1 className="text-2xl font-black">Create your safe food profile</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Twiggy Genie enforces your diet and allergens strictly in code on every order.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Full Name</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none focus:ring-2 focus:ring-[#F26419]/50"
                placeholder="Aarav Sharma"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>City</span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none focus:ring-2 focus:ring-[#F26419]/50"
                placeholder="aarav@example.com"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Password (6+ chars)</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none focus:ring-2 focus:ring-[#F26419]/50"
                placeholder="••••••••"
              />
            </label>
          </div>

          <label className="block space-y-1.5 text-sm font-semibold">
            <span>Delivery Address</span>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none"
              placeholder="12 MG Road, Indiranagar"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Diet</span>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 outline-none"
              >
                {DIETS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Default Budget (₹)</span>
              <input
                type="number"
                min={50}
                max={20000}
                value={defaultBudget}
                onChange={(e) => setDefaultBudget(Number(e.target.value))}
                className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold">Allergens to strictly block</p>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[#F26419] text-white shadow-sm'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-soft)]'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-3d-orange w-full rounded-2xl py-3 text-sm font-extrabold disabled:opacity-50"
          >
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="text-center text-sm text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link href="/login" className="font-bold text-[#F26419] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </motion.div>
  );
}
