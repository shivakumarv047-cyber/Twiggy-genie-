'use client';

import { motion } from 'framer-motion';
import { CheckCircle2, ChefHat, Clock, MapPin, PackageCheck, Sparkles, XCircle } from 'lucide-react';
import type { OrderData, OrderStatus } from '@/lib/types';

const STEPS: Array<{ status: OrderStatus; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { status: 'PLACED', label: 'Placed', icon: Clock },
  { status: 'ACCEPTED', label: 'Accepted', icon: Sparkles },
  { status: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { status: 'OUT_FOR_DELIVERY', label: 'On the way', icon: MapPin },
  { status: 'DELIVERED', label: 'Delivered', icon: PackageCheck },
];

export function OrderTimeline({ order, compact = false }: { order: OrderData; compact?: boolean }) {
  const isCancelled = order.status === 'CANCELLED';
  const activeIdx = STEPS.findIndex((s) => s.status === order.status);
  const restName = order.restaurantName ?? order.restaurant_name ?? 'Restaurant';
  const total = order.totalAmount ?? order.total_amount ?? 0;
  const eta = order.etaMinutes ?? order.eta_minutes ?? 25;

  return (
    <div className={`glass-card rounded-2xl ${compact ? 'p-3.5' : 'p-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Order #{order.id.slice(-8)}
          </p>
          <h4 className={`font-bold ${compact ? 'text-sm' : 'text-lg'}`}>{restName}</h4>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-orange-100 px-2.5 py-1 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
            ₹{total}
          </span>
          {!isCancelled && order.status !== 'DELIVERED' && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              ETA {eta} min
            </span>
          )}
        </div>
      </div>

      {isCancelled ? (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <XCircle className="h-5 w-5 shrink-0" />
          <span>This order was cancelled.</span>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-0 right-0 top-4 h-1 rounded-full bg-stone-200 dark:bg-stone-800" />
          <motion.div
            className="absolute left-0 top-4 h-1 rounded-full bg-gradient-to-r from-[#F26419] to-[#16423C]"
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(0, activeIdx) * 25}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
          <div className="relative flex justify-between">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const done = idx <= activeIdx;
              const current = idx === activeIdx;
              return (
                <div key={step.status} className="flex flex-col items-center gap-1.5 text-center w-16">
                  <motion.div
                    animate={current ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                    transition={{ duration: 1.4, repeat: current ? Infinity : 0 }}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-sm ${
                      done
                        ? 'border-[#16423C] bg-[#F26419] text-white'
                        : 'border-stone-300 bg-[var(--bg-elevated)] text-stone-400 dark:border-stone-700'
                    }`}
                  >
                    {idx < activeIdx ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                  </motion.div>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      done ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!compact && order.events.length > 0 && (
        <ul className="mt-5 space-y-2 border-t border-[var(--border-soft)] pt-4 text-sm">
          {order.events.map((ev, i) => (
            <li key={`${ev.status}-${i}`} className="flex items-start justify-between gap-3">
              <div>
                <span className="font-semibold text-[#F26419]">{ev.status.replaceAll('_', ' ')}</span>
                <span className="ml-2 text-[var(--text-muted)]">{ev.note}</span>
              </div>
              <span className="shrink-0 text-xs text-[var(--text-muted)]">
                {new Date(ev.createdAt ?? ev.created_at ?? Date.now()).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
