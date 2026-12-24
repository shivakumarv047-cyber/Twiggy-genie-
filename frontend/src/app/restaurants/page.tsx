'use client';

import { motion } from 'framer-motion';
import { Clock, Flame, MapPin, Search, ShieldAlert, Star } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { CITIES, CUISINES, apiFetch } from '@/lib/api';
import type { RestaurantCardData } from '@/lib/types';

function RestaurantsContent() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [city, setCity] = useState(params.get('city') ?? user?.city ?? 'Bengaluru');
  const [cuisine, setCuisine] = useState('');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxSpice, setMaxSpice] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (city) qs.set('city', city);
    if (cuisine) qs.set('cuisine', cuisine);
    if (search.trim()) qs.set('search', search.trim());
    if (vegOnly) qs.set('veg', 'veg');
    if (maxPrice) qs.set('max_price', maxPrice);
    if (minRating) qs.set('min_rating', minRating);
    if (maxSpice !== '') qs.set('max_spice', maxSpice);
    if (maxEta) qs.set('max_eta', maxEta);
    if (onlyOpen) qs.set('only_open', 'true');

    apiFetch<{ restaurants: RestaurantCardData[] }>(`/api/restaurants?${qs.toString()}`)
      .then((res) => {
        if (active) setRestaurants(res.restaurants);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load restaurants.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [city, cuisine, search, vegOnly, maxPrice, minRating, maxSpice, maxEta, onlyOpen, user?.id]);

  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Explore Restaurants</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Live distance-based ETA across {city} {user ? `· Filtered safely for ${user.diet}` : ''}
          </p>
        </div>
        <span className="rounded-full bg-[#16423C] text-white px-3.5 py-1.5 text-xs font-bold">
          {restaurants.length} matches
        </span>
      </div>

      {/* Filters */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-center">
        <div className="col-span-2 relative">
          <Search className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search restaurants or cuisine…"
            className="w-full h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] pl-9 pr-3 text-sm outline-none"
          />
        </div>

        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City" className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold">
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <select value={cuisine} onChange={(e) => setCuisine(e.target.value)} aria-label="Cuisine" className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold">
          <option value="">All cuisines</option>
          {CUISINES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <input type="number" min={50} placeholder="Max ₹" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold" />
        <input type="number" min={0} max={5} step={0.1} placeholder="Min ★" value={minRating} onChange={(e) => setMinRating(e.target.value)} className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold" />
        <select value={maxSpice} onChange={(e) => setMaxSpice(e.target.value)} aria-label="Max spice" className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold">
          <option value="">Any spice</option>
          {[0, 1, 2, 3, 4, 5].map((s) => <option key={s} value={s}>Spice ≤ {s}</option>)}
        </select>
        <input type="number" min={10} placeholder="Max ETA m" value={maxEta} onChange={(e) => setMaxEta(e.target.value)} className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold" />

        <div className="col-span-2 sm:col-span-4 lg:col-span-8 flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={() => setVegOnly((v) => !v)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${vegOnly ? 'bg-emerald-600 text-white' : 'btn-3d-cream'}`}>
            Pure Veg Dishes
          </button>
          <button type="button" onClick={() => setOnlyOpen((v) => !v)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${onlyOpen ? 'bg-[#F26419] text-white' : 'btn-3d-cream'}`}>
            Open Now Only
          </button>
          {(cuisine || search || vegOnly || maxPrice || minRating || maxSpice !== '' || maxEta || onlyOpen) && (
            <button
              type="button"
              onClick={() => {
                setCuisine('');
                setSearch('');
                setVegOnly(false);
                setMaxPrice('');
                setMinRating('');
                setMaxSpice('');
                setMaxEta('');
                setOnlyOpen(false);
              }}
              className="rounded-full px-3.5 py-1.5 text-xs font-bold text-rose-600 hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="glass-card rounded-2xl p-6 text-center text-sm text-rose-600 font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="glass-card rounded-3xl p-5 h-44 skeleton" />
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-2">
          <p className="text-lg font-black">No matching restaurants found</p>
          <p className="text-sm text-[var(--text-muted)]">
            Try raising your max price, ETA, or switching city.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {restaurants.map((r, i) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.25) }}
            >
              <Link
                href={`/restaurants/${r.id}`}
                className="block glass-card card-lift rounded-3xl p-5 h-full space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">{r.id}</span>
                      {!r.is_open && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          CLOSED
                        </span>
                      )}
                    </div>
                    <h3 className="font-black text-lg leading-snug mt-0.5">{r.name}</h3>
                    <p className="text-xs font-semibold text-[#F26419]">{r.cuisine}</p>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    <Star className="h-3 w-3 fill-current" />
                    {r.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#16423C] dark:text-emerald-300" />
                    ~{r.estimated_eta_minutes}m
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {r.distance_km} km
                  </span>
                  <span>{'₹'.repeat(r.price_band)}</span>
                  {r.min_dish_price && <span>from ₹{r.min_dish_price}</span>}
                </div>

                {r.injection_detected && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    Untrusted listing text neutralized
                  </div>
                )}

                {r.safe_sample_dishes.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {r.safe_sample_dishes.slice(0, 2).map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300"
                      >
                        <Flame className="h-2.5 w-2.5 text-[#F26419]" />
                        {d.name} · ₹{d.price}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RestaurantsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-64 rounded-3xl" />}>
      <RestaurantsContent />
    </Suspense>
  );
}
