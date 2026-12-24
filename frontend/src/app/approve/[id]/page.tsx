'use client';

import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch, getStoredToken } from '@/lib/api';
import type { CartSummary } from '@/lib/types';

interface ConfirmationView {
  confirmation_id: string;
  expires_at: string;
  used_at: string | null;
  requires_second_confirmation: boolean;
  first_confirmed: boolean;
  second_confirmed: boolean;
  ready_to_place: boolean;
  total_amount: number;
  high_value_threshold: number;
  summary: CartSummary;
  delivery_address: string;
  delivery_city: string;
}

function ApproveContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const overrideToken = searchParams.get('token');
  const activeToken = overrideToken ?? getStoredToken();

  const [details, setDetails] = useState<ConfirmationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    if (!activeToken || !id) return;
    apiFetch<ConfirmationView>(`/api/orders/confirmations/${id}`, { token: activeToken })
      .then(setDetails)
      .catch((err) => setError(err instanceof Error ? err.message : 'Confirmation not found.'));
  };

  useEffect(() => {
    load();
  }, [id, activeToken, user?.id]);

  const confirmStep = async () => {
    if (!activeToken || !id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ status: 'READY_TO_PLACE' | 'AWAITING_SECOND_CONFIRMATION' }>(
        '/api/orders/confirm-step',
        {
          method: 'POST',
          token: activeToken,
          body: JSON.stringify({ confirmation_id: id }),
        }
      );
      setMessage(
        res.status === 'AWAITING_SECOND_CONFIRMATION'
          ? 'Step 1 confirmed! Review again and click Step 2 to approve.'
          : 'Approved! Your assistant can now call place_order — or click Place Order below.'
      );
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record confirmation.');
    } finally {
      setBusy(false);
    }
  };

  const placeNow = async () => {
    if (!activeToken || !id) return;
    setBusy(true);
    setError(null);
    try {
      const order = await apiFetch<{ id: string }>('/api/orders', {
        method: 'POST',
        token: activeToken,
        body: JSON.stringify({ confirmation_id: id }),
      });
      router.push(`/orders/${order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order.');
    } finally {
      setBusy(false);
    }
  };

  if (!activeToken) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center max-w-md mx-auto mt-10 space-y-4">
        <h1 className="text-2xl font-black">Log in to approve this order</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Sign in with your Twiggy Genie account (or open this link with your eval token) to confirm your order.
        </p>
        <Link href="/login" className="btn-3d-orange inline-block rounded-2xl px-6 py-3 text-sm font-bold">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto py-8 space-y-5">
      <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-[#16423C] dark:text-emerald-300" />
          <h1 className="text-2xl font-black">Approve Order</h1>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {message}
          </div>
        )}

        {!details ? (
          <div className="h-36 rounded-2xl skeleton" />
        ) : (
          <>
            <div className="space-y-2 text-sm">
              <p className="font-bold">{details.summary.restaurant_name ?? 'Restaurant'}</p>
              <ul className="divide-y divide-[var(--border-soft)]">
                {details.summary.items.map((item) => (
                  <li key={item.dish_id} className="py-1.5 flex justify-between">
                    <span>
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-semibold">₹{item.line_total}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-[var(--border-soft)] pt-2 flex justify-between font-black text-base">
                <span>Total</span>
                <span>₹{details.total_amount}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Deliver to: {details.delivery_address} ({details.delivery_city})
              </p>
            </div>

            {details.requires_second_confirmation && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Total exceeds ₹{details.high_value_threshold}. Two separate confirmations are required in the web app.
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className={details.first_confirmed ? 'text-emerald-700 dark:text-emerald-300' : 'text-[var(--text-muted)]'}>
                {details.first_confirmed ? '✓ Step 1 confirmed' : '○ Step 1 pending'}
              </span>
              {details.requires_second_confirmation && (
                <span className={details.second_confirmed ? 'text-emerald-700 dark:text-emerald-300' : 'text-[var(--text-muted)]'}>
                  {details.second_confirmed ? '✓ Step 2 confirmed' : '○ Step 2 pending'}
                </span>
              )}
            </div>

            {details.used_at ? (
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                This order has already been placed.
              </div>
            ) : details.ready_to_place ? (
              <button
                type="button"
                disabled={busy}
                onClick={placeNow}
                className="btn-3d-green w-full rounded-2xl py-3 text-sm font-extrabold disabled:opacity-50"
              >
                {busy ? 'Placing order…' : 'Place Order Now'}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={confirmStep}
                className="btn-3d-orange w-full rounded-2xl py-3 text-sm font-extrabold disabled:opacity-50"
              >
                {busy
                  ? 'Confirming…'
                  : details.requires_second_confirmation
                    ? details.first_confirmed
                      ? 'Step 2: Final Confirm'
                      : 'Step 1: Confirm Order'
                    : 'Confirm Order'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function ApproveOrderPage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-3xl skeleton max-w-lg mx-auto mt-8" />}>
      <ApproveContent />
    </Suspense>
  );
}
