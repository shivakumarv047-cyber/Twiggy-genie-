'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { OrderTimeline } from '@/components/OrderTimeline';
import { apiFetch } from '@/lib/api';
import type { OrderData } from '@/lib/types';

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ orders: OrderData[] }>('/api/orders')
      .then((res) => setOrders(res.orders))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-4 max-w-md mx-auto mt-10">
        <h1 className="text-2xl font-black">Log in to track your orders</h1>
        <Link href="/login" className="btn-3d-orange inline-block rounded-2xl px-6 py-3 text-sm font-bold">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-2 max-w-4xl mx-auto">
      <h1 className="text-3xl font-black">Your Orders</h1>

      {loading ? (
        <div className="space-y-4">
          <div className="h-36 rounded-3xl skeleton" />
          <div className="h-36 rounded-3xl skeleton" />
        </div>
      ) : orders.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3">
          <p className="text-lg font-black">No orders yet</p>
          <p className="text-sm text-[var(--text-muted)]">Chat with Twiggy Genie to place your first safe order.</p>
          <Link href="/chat" className="btn-3d-orange inline-block rounded-2xl px-6 py-3 text-sm font-bold">
            Open Genie Chat
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Link key={order.id} href={`/orders/${order.id}`} className="block transition hover:scale-[1.01]">
              <OrderTimeline order={order} compact />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
