'use client';

import { Users } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { apiFetch } from '@/lib/api';

interface GroupCartView {
  shareCode: string;
  title: string;
  restaurantId: string | null;
  items: Array<{
    id: string;
    addedByName: string;
    quantity: number;
    dish: { id: string; name: string; price: number };
  }>;
}

export default function GroupCartPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { user, refreshCart } = useAuth();
  const [group, setGroup] = useState<GroupCartView | null>(null);
  const [addedBy, setAddedBy] = useState('');
  const [dishId, setDishId] = useState('D0001');
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    apiFetch<GroupCartView>(`/api/group-carts/${code}`)
      .then(setGroup)
      .catch((err) => setMsg(err instanceof Error ? err.message : 'Group cart not found.'));
  };

  useEffect(() => {
    load();
  }, [code]);

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch(`/api/group-carts/${code}/items`, {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId.trim().toUpperCase(), added_by_name: addedBy || 'Guest', quantity: 1 }),
      });
      load();
      setMsg('Added to group cart!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not add item.');
    }
  };

  const mergeToMyCart = async () => {
    await apiFetch(`/api/group-carts/${code}/merge`, { method: 'POST' });
    await refreshCart();
    router.push('/chat');
  };

  if (!group) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center max-w-lg mx-auto mt-10">
        {msg ?? 'Loading group cart…'}
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6 py-4">
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-[#F26419]" />
          <h1 className="text-2xl font-black">{group.title}</h1>
        </div>
        <p className="text-xs font-mono text-[var(--text-muted)]">Share code: {group.shareCode}</p>

        <ul className="divide-y divide-[var(--border-soft)] text-sm">
          {group.items.length === 0 ? (
            <li className="py-4 text-[var(--text-muted)]">No dishes added yet.</li>
          ) : (
            group.items.map((item) => (
              <li key={item.id} className="py-2.5 flex justify-between">
                <span>
                  <strong>{item.addedByName}</strong>: {item.quantity}× {item.dish.name}
                </span>
                <span className="font-bold">₹{item.dish.price * item.quantity}</span>
              </li>
            ))
          )}
        </ul>

        <form onSubmit={addItem} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
          <input value={addedBy} onChange={(e) => setAddedBy(e.target.value)} placeholder="Your name" className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-sm" />
          <input value={dishId} onChange={(e) => setDishId(e.target.value)} placeholder="Dish ID (e.g. D0001)" className="h-10 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 text-sm font-mono" />
          <button type="submit" className="btn-3d-orange h-10 rounded-xl text-xs font-bold">Add dish</button>
        </form>

        {msg && <p className="text-xs font-semibold text-[#F26419]">{msg}</p>}

        {user && group.items.length > 0 && (
          <button type="button" onClick={mergeToMyCart} className="btn-3d-green w-full rounded-2xl py-3 text-sm font-bold">
            Merge into My Cart &amp; Preview in Genie Chat
          </button>
        )}
      </div>
    </div>
  );
}
