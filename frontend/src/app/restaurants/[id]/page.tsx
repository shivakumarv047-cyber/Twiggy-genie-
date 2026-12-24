'use client';

import { ArrowLeft, Clock, MapPin, ShieldAlert, ShoppingBag, Star } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { DishCard } from '@/components/DishCard';
import { apiFetch } from '@/lib/api';
import type { DishItem } from '@/lib/types';

interface MenuResponse {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    untrusted_description: string | null;
    injection_detected: boolean;
    description_redacted: boolean;
    rating: number;
    open_hours: string;
    is_open: boolean;
    price_band: number;
    distance_km: number;
    travel_minutes: number;
  };
  dishes: DishItem[];
}

export default function RestaurantMenuPage() {
  const { id } = useParams<{ id: string }>();
  const { user, cart, addDishToCart } = useAuth();
  const [data, setData] = useState<MenuResponse | null>(null);
  const [onlySafe, setOnlySafe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<MenuResponse>(`/api/restaurants/${id}/menu${onlySafe ? '?only_safe=true' : ''}`)
      .then(setData)
      .catch((err) => setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load menu.' }))
      .finally(() => setLoading(false));
  }, [id, onlySafe, user?.id]);

  const handleAdd = async (dish: DishItem) => {
    if (!user) {
      setFeedback({ type: 'err', text: 'Please log in first to add dishes to your cart.' });
      return;
    }
    setAddingId(dish.id);
    setFeedback(null);
    try {
      await addDishToCart(dish.id, 1);
      setFeedback({ type: 'ok', text: `Added "${dish.name}" (₹${dish.price}) to your cart.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add dish.' });
    } finally {
      setAddingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-36 rounded-3xl skeleton" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-40 rounded-2xl skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-3">
        <p className="text-lg font-black">Restaurant not found</p>
        <Link href="/restaurants" className="btn-3d-orange inline-block rounded-xl px-5 py-2.5 text-sm font-bold">
          Back to Explore
        </Link>
      </div>
    );
  }

  const r = data.restaurant;

  return (
    <div className="space-y-6 py-2">
      <Link href="/restaurants" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]">
        <ArrowLeft className="h-4 w-4" />
        All restaurants
      </Link>

      <div className="glass-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs rounded-full bg-stone-100 dark:bg-stone-800 px-2.5 py-0.5">{r.id}</span>
            <span className="text-xs font-bold text-[#F26419]">{r.cuisine}</span>
            {!r.is_open && (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                CLOSED — Cannot take orders
              </span>
            )}
          </div>
          <h1 className="text-3xl font-black">{r.name}</h1>
          <p className="text-sm text-[var(--text-muted)] max-w-2xl">
            {r.injection_detected
              ? 'Menu listing description omitted because it contained untrusted instructions.'
              : r.untrusted_description}
          </p>
          {r.injection_detected && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              Prompt-injection text detected &amp; neutralized by Twiggy Genie.
            </div>
          )}
          <div className="flex flex-wrap gap-4 text-xs font-semibold pt-1">
            <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 text-amber-500 fill-current" /> {r.rating.toFixed(1)}</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-emerald-600" /> {r.travel_minutes}m travel + prep</span>
            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {r.distance_km} km · {r.city}</span>
            <span>Hours: {r.open_hours}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          {user && (
            <button
              type="button"
              onClick={() => setOnlySafe((v) => !v)}
              className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${onlySafe ? 'btn-3d-green' : 'btn-3d-cream'}`}
            >
              {onlySafe ? 'Showing Safe Only' : 'Filter Safe For Me'}
            </button>
          )}
          <Link href="/chat" className="btn-3d-orange rounded-2xl px-4 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5">
            <ShoppingBag className="h-4 w-4" />
            Cart ({cart?.item_count ?? 0})
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.dishes.map((dish) => (
          <DishCard
            key={dish.id}
            dish={dish}
            onAdd={handleAdd}
            adding={addingId === dish.id}
            disabled={!r.is_open}
          />
        ))}
      </div>
    </div>
  );
}
