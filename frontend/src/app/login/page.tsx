'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { GenieMascot } from '@/components/GenieMascot';
import { apiFetch } from '@/lib/api';
import type { UserProfile } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.token, res.user);
      router.push('/chat');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-md py-10"
    >
      <div className="glass-card rounded-3xl p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <GenieMascot size={64} mood="happy" className="mx-auto" />
          <h1 className="text-2xl font-black">Welcome back</h1>
          <p className="text-sm text-[var(--text-muted)]">Log in to order safely with Twiggy Genie.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none focus:ring-2 focus:ring-[#F26419]/50"
              placeholder="you@example.com"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 outline-none focus:ring-2 focus:ring-[#F26419]/50"
              placeholder="••••••••"
            />
          </label>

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
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="text-center text-sm text-[var(--text-muted)]">
          New here?{' '}
          <Link href="/signup" className="font-bold text-[#F26419] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </motion.div>
  );
}
