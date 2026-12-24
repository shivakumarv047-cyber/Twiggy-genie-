'use client';

import { Flame, Plus, ShieldAlert, Star } from 'lucide-react';
import type { DishItem } from '@/lib/types';

function vegDot(vegType: DishItem['veg_type']) {
  if (vegType === 'veg') return 'border-emerald-600 bg-emerald-600';
  if (vegType === 'egg') return 'border-amber-500 bg-amber-500';
  return 'border-red-600 bg-red-600';
}

export function DishCard({
  dish,
  onAdd,
  adding = false,
  disabled = false,
}: {
  dish: DishItem;
  onAdd?: (dish: DishItem) => void;
  adding?: boolean;
  disabled?: boolean;
}) {
  const unsafe = dish.safe_for_user === false;

  return (
    <div
      className={`glass-card card-lift rounded-2xl p-4 flex flex-col justify-between gap-3 ${
        unsafe ? 'opacity-75 border-amber-300/70 dark:border-amber-700/60' : ''
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                dish.veg_type === 'veg'
                  ? 'border-emerald-600'
                  : dish.veg_type === 'egg'
                    ? 'border-amber-500'
                    : 'border-red-600'
              }`}
              title={dish.veg_type}
            >
              <span className={`h-2 w-2 rounded-full ${vegDot(dish.veg_type)}`} />
            </span>
            <h4 className="font-bold text-[15px] leading-snug">{dish.name}</h4>
          </div>
          <span className="shrink-0 flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <Star className="h-3 w-3 fill-current" />
            {dish.rating.toFixed(1)}
          </span>
        </div>

        {dish.restaurant_name && (
          <p className="text-xs font-medium text-[var(--text-muted)]">{dish.restaurant_name}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          {dish.jain_friendly && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              Jain
            </span>
          )}
          <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-2 py-0.5 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300">
            <Flame className="h-3 w-3" />
            {dish.spice_level}/5
          </span>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
            {dish.eta_minutes ? `${dish.eta_minutes}m ETA` : `${dish.prep_minutes}m prep`}
          </span>
          {dish.allergens.map((a) => (
            <span
              key={a}
              className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {a}
            </span>
          ))}
        </div>

        {unsafe && dish.safety_violations && dish.safety_violations.length > 0 && (
          <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{dish.safety_violations[0]}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-lg font-extrabold text-[#16423C] dark:text-emerald-300">
          ₹{dish.price}
        </span>
        {onAdd && (
          <button
            type="button"
            disabled={disabled || unsafe || adding}
            onClick={() => onAdd(dish)}
            className="btn-3d-orange inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5" />
            {unsafe ? 'Blocked' : adding ? 'Adding…' : 'Add'}
          </button>
        )}
      </div>
    </div>
  );
}
