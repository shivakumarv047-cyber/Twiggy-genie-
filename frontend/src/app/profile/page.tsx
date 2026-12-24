'use client';

import { Copy, Check, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { ALLERGENS, CITIES, DIETS, apiFetch } from '@/lib/api';
import type { Diet, UserProfile } from '@/lib/types';

export default function ProfilePage() {
  const { user, token, refreshProfile } = useAuth();
  const [name, setName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [address, setAddress] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudget, setDefaultBudget] = useState(500);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [groupLink, setGroupLink] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setCity(user.city);
    setAddress(user.address);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setDefaultBudget(user.defaultBudget);
  }, [user]);

  if (!user) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-4 max-w-md mx-auto mt-10">
        <h1 className="text-2xl font-black">Sign in to manage your profile</h1>
        <Link href="/login" className="btn-3d-orange inline-block rounded-2xl px-6 py-3 text-sm font-bold">
          Log in
        </Link>
      </div>
    );
  }

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, city, address, diet, allergens, defaultBudget: Number(defaultBudget) }),
      });
      await refreshProfile();
      setSavedMsg('Profile saved! Safety rules updated immediately.');
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const copyToken = async () => {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const createGroupOrder = async () => {
    const gc = await apiFetch<{ shareCode: string }>('/api/group-carts', {
      method: 'POST',
      body: JSON.stringify({ title: `${user.name.split(' ')[0]}'s Group Order` }),
    });
    setGroupLink(`${window.location.origin}/group/${gc.shareCode}`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-black">Your Food & Safety Profile</h1>
            <p className="text-sm text-[var(--text-muted)]">{user.email}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Enforced
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4" />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>City</span>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3">
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 text-sm font-semibold">
            <span>Delivery Address</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4" />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Diet</span>
              <select value={diet} onChange={(e) => setDiet(e.target.value as Diet)} className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3">
                {DIETS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>Default Budget (₹)</span>
              <input type="number" min={50} max={50000} value={defaultBudget} onChange={(e) => setDefaultBudget(Number(e.target.value))} className="w-full h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4" />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold">Allergens</p>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active ? 'bg-[#F26419] text-white' : 'bg-[var(--bg-elevated)] border border-[var(--border-soft)]'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          {savedMsg && <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{savedMsg}</p>}

          <button type="submit" disabled={saving} className="btn-3d-orange rounded-2xl px-6 py-3 text-sm font-extrabold">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </div>

      {/* MCP Bearer Token + Group Cart Extras */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <h2 className="font-black text-lg">Connect an MCP Assistant</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Copy your Bearer token to connect Claude Desktop, Cursor, or MCP Inspector directly to <code>/mcp</code>.
        </p>
        <div className="flex gap-2">
          <input readOnly value={token ?? ''} className="flex-1 h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-xs font-mono" />
          <button type="button" onClick={copyToken} className="btn-3d-green rounded-xl px-4 text-xs font-bold inline-flex items-center gap-1.5">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="glass-card rounded-3xl p-6 space-y-3">
        <h2 className="font-black text-lg flex items-center gap-2">
          <Users className="h-5 w-5 text-[#F26419]" />
          Start a Group Cart
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          Share a link with friends so everyone adds dishes (checked against your safety profile!).
        </p>
        <button type="button" onClick={createGroupOrder} className="btn-3d-cream rounded-xl px-4 py-2.5 text-xs font-bold">
          Generate Share Link
        </button>
        {groupLink && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-mono break-all">
            <Link href={groupLink.replace(window.location.origin, '')} className="underline text-[#16423C] dark:text-emerald-300">
              {groupLink}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
