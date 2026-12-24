'use client';

import { ArrowLeft, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { OrderTimeline } from '@/components/OrderTimeline';
import { API_URL, apiFetch, getStoredToken } from '@/lib/api';
import type { OrderData } from '@/lib/types';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!user || !id) return;
    apiFetch<OrderData>(`/api/orders/${id}`)
      .then(setOrder)
      .catch((err) => setError(err instanceof Error ? err.message : 'Order not found.'));

    const token = getStoredToken();
    if (!token) return;
    const es = new EventSource(`${API_URL}/api/orders/${id}/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('snapshot', (ev) => {
      try {
        setOrder(JSON.parse((ev as MessageEvent).data));
      } catch {}
    });
    es.addEventListener('status', (ev) => {
      try {
        const evt = JSON.parse((ev as MessageEvent).data) as { order: OrderData };
        setOrder(evt.order);
      } catch {}
    });
    return () => es.close();
  }, [id, user]);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    setError(null);
    try {
      const updated = await apiFetch<OrderData>(`/api/orders/${order.id}/cancel`, { method: 'POST' });
      setOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot cancel order.');
    } finally {
      setCancelling(false);
    }
  };

  if (!user) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-4 max-w-md mx-auto mt-10">
        <h1 className="text-2xl font-black">Log in to view this order</h1>
        <Link href="/login" className="btn-3d-orange inline-block rounded-2xl px-6 py-3 text-sm font-bold">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 py-2">
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]">
        <ArrowLeft className="h-4 w-4" />
        Back to orders
      </Link>

      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!order ? (
        <div className="h-64 rounded-3xl skeleton" />
      ) : (
        <>
          <OrderTimeline order={order} />

          <div className="glass-card rounded-3xl p-6 space-y-4">
            <h3 className="font-black text-lg">Items</h3>
            <ul className="divide-y divide-[var(--border-soft)] text-sm">
              {order.items.map((item, i) => (
                <li key={i} className="py-2 flex justify-between">
                  <span>
                    {item.quantity}× {item.dishName ?? item.dish_name}
                  </span>
                  <span className="font-bold">₹{(item.unitPrice ?? item.unit_price ?? 0) * item.quantity}</span>
                </li>
              ))}
            </ul>
            <div className="border-t border-[var(--border-soft)] pt-3 flex justify-between font-black text-base">
              <span>Total Paid</span>
              <span>₹{order.totalAmount ?? order.total_amount}</span>
            </div>

            {['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="btn-3d-cream inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold text-rose-600"
              >
                <XCircle className="h-4 w-4" />
                {cancelling ? 'Cancelling…' : 'Cancel Order'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
