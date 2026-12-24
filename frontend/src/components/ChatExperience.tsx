'use client';

import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { API_URL, apiFetch, getStoredToken } from '@/lib/api';
import type {
  CartSummary,
  DishItem,
  OrderData,
  PreviewOrderData,
  ToolTraceItem,
} from '@/lib/types';
import { useAuth } from './AuthContext';
import { DishCard } from './DishCard';
import { GenieMascot, type GenieMood } from './GenieMascot';
import { OrderTimeline } from './OrderTimeline';
import { ToolCallTrace } from './ToolCallTrace';

interface ChatMessageUI {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCalls?: ToolTraceItem[];
  dishes?: DishItem[];
  preview?: PreviewOrderData;
  order?: OrderData;
  isError?: boolean;
}

const DEFAULT_CHIPS = [
  'Order something spicy under ₹300 in 30 min',
  'Kuch halka veg aur less spicy dikhao',
  'Show top rated desserts under ₹150',
  'Make it two',
];

export function ChatExperience({ compact = false }: { compact?: boolean }) {
  const { user, token, cart, setCartDirect, addDishToCart, refreshCart } = useAuth();
  const [messages, setMessages] = useState<ChatMessageUI[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [mood, setMood] = useState<GenieMood>('idle');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [showToolTrace, setShowToolTrace] = useState(false);
  const [listening, setListening] = useState(false);
  const [usualLabel, setUsualLabel] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmStepById, setConfirmStepById] = useState<Record<string, 'first' | 'second'>>({});
  const [placedPreviewIds, setPlacedPreviewIds] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const sessionId = 'default';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  // Load history + "your usual" memory
  useEffect(() => {
    if (!token) return;
    apiFetch<{ messages: Array<{ id: string; role: 'user' | 'assistant'; content: string; toolCalls?: ToolTraceItem[] }> }>(
      `/api/chat/history?sessionId=${sessionId}`
    )
      .then((res) => {
        if (res.messages.length > 0) {
          setMessages(
            res.messages.map((m) => ({
              id: m.id,
              role: m.role,
              text: m.content,
              toolCalls: Array.isArray(m.toolCalls) ? m.toolCalls : undefined,
            }))
          );
        }
      })
      .catch(() => {});

    apiFetch<{ hasUsual: boolean; label?: string; restaurantName?: string }>('/api/extras/usual')
      .then((res) => {
        if (res.hasUsual && res.label) {
          setUsualLabel(`${res.label} from ${res.restaurantName}`);
        }
      })
      .catch(() => {});
  }, [token]);

  // Live SSE order updates pushed directly into the chat!
  useEffect(() => {
    if (!token) return;
    const es = new EventSource(`${API_URL}/api/orders/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('order_update', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          orderId: string;
          status: string;
          note: string;
          order: OrderData;
        };
        setMessages((prev) => {
          const existingIdx = prev.findIndex((m) => m.order?.id === data.orderId);
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = { ...copy[existingIdx], order: data.order };
            return copy;
          }
          return [
            ...prev,
            {
              id: `order-sse-${data.orderId}-${Date.now()}`,
              role: 'assistant',
              text: `Live order update: **${data.status.replaceAll('_', ' ')}** — ${data.note}`,
              order: data.order,
            },
          ];
        });
      } catch {
        // ignore parse errors
      }
    });
    return () => es.close();
  }, [token]);

  const speak = (text: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.replace(/[*_`#]/g, '');
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'en-IN';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    const SR =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) {
      setNotice('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SR() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
    };
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) setInput((prev) => `${prev ? `${prev} ` : ''}${transcript}`);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming || !token) return;
    setInput('');
    setNotice(null);

    const userMsg: ChatMessageUI = { id: `u-${Date.now()}`, role: 'user', text };
    const assistantId = `a-${Date.now()}`;
    const placeholder: ChatMessageUI = { id: assistantId, role: 'assistant', text: '', toolCalls: [] };
    setMessages((prev) => [...prev, userMsg, placeholder]);
    setStreaming(true);
    setMood('thinking');

    try {
      const res = await fetch(`${API_URL}/api/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getStoredToken() ?? ''}`,
        },
        body: JSON.stringify({ message: text, sessionId }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message ?? 'Could not connect to Genie.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (payloadStr === '[DONE]') continue;

          try {
            const evt = JSON.parse(payloadStr) as {
              type: string;
              delta?: string;
              id?: string;
              toolName?: string;
              args?: unknown;
              trace?: ToolTraceItem;
              cart?: CartSummary;
              preview?: PreviewOrderData;
              order?: OrderData;
              dishes?: DishItem[];
              message?: string;
              text?: string;
            };

            if (evt.type === 'text-delta' && evt.delta) {
              finalText += evt.delta;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + evt.delta } : m))
              );
            } else if (evt.type === 'tool-result' && evt.trace) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, toolCalls: [...(m.toolCalls ?? []), evt.trace!] }
                    : m
                )
              );
            } else if (evt.type === 'cart-update' && evt.cart) {
              setCartDirect(evt.cart);
            } else if (evt.type === 'preview' && evt.preview) {
              setMood(evt.preview.requires_second_confirmation ? 'warning' : 'happy');
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, preview: evt.preview } : m))
              );
            } else if (evt.type === 'order' && evt.order) {
              setMood('happy');
              void refreshCart();
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, order: evt.order } : m))
              );
            } else if (evt.type === 'dishes' && evt.dishes) {
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, dishes: evt.dishes } : m))
              );
            } else if (evt.type === 'error' && evt.message) {
              setMood('warning');
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, text: m.text || evt.message!, isError: true }
                    : m
                )
              );
            } else if (evt.type === 'done' && evt.text) {
              finalText = evt.text;
            }
          } catch {
            // ignore malformed chunk
          }
        }
      }

      if (finalText) speak(finalText);
      if (!finalText.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.preview && !m.order && !m.isError
              ? {
                  ...m,
                  text: 'Genie paused due to a temporary rate limit. You can click Preview Order on your cart or retry in a moment.',
                  isError: true,
                }
              : m
          )
        );
      }
      setMood('happy');
    } catch (err) {
      setMood('warning');
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: msg, isError: true } : m))
      );
    } finally {
      setStreaming(false);
    }
  };

  const handleQuickAdd = async (dish: DishItem) => {
    setAddingId(dish.id);
    setNotice(null);
    try {
      await addDishToCart(dish.id, 1);
      setNotice(`Added "${dish.name}" to your cart!`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not add dish.');
    } finally {
      setAddingId(null);
    }
  };

  const handleDirectPreview = async () => {
    if (previewBusy || !token) return;
    setPreviewBusy(true);
    setNotice(null);
    setMood('thinking');
    try {
      const preview = await apiFetch<PreviewOrderData>('/api/orders/preview', { method: 'POST' });
      setCartDirect(preview.summary);
      setMood(preview.requires_second_confirmation ? 'warning' : 'happy');
      setMessages((prev) => [
        ...prev,
        {
          id: `preview-${preview.confirmation_id}`,
          role: 'assistant',
          text: preview.requires_second_confirmation
            ? `Order preview ready for **${preview.summary.restaurant_name}** (₹${preview.summary.total_amount}). Because it exceeds ₹2,000, please confirm **twice** below.`
            : `Order preview ready for **${preview.summary.restaurant_name}** (₹${preview.summary.total_amount}). Tap **Yes, Confirm Order** below to place it!`,
          preview,
        },
      ]);
    } catch (err) {
      setMood('warning');
      setNotice(err instanceof Error ? err.message : 'Could not generate order preview.');
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleDirectConfirm = async (preview: PreviewOrderData, isSecondStep = false) => {
    if (confirmingId) return;
    setConfirmingId(preview.confirmation_id);
    setNotice(null);
    try {
      if (preview.requires_second_confirmation && !isSecondStep) {
        const ack = await apiFetch<{ status: 'READY_TO_PLACE' | 'AWAITING_SECOND_CONFIRMATION' }>(
          '/api/orders/confirm-step',
          {
            method: 'POST',
            body: JSON.stringify({ confirmation_id: preview.confirmation_id }),
          }
        );
        if (ack.status === 'AWAITING_SECOND_CONFIRMATION') {
          setConfirmStepById((prev) => ({ ...prev, [preview.confirmation_id]: 'second' }));
          setMood('warning');
          setNotice('First confirmation recorded! Because total exceeds ₹2,000, tap "Step 2: Final Confirm" to place.');
          return;
        }
      }

      if (preview.requires_second_confirmation && isSecondStep) {
        await apiFetch('/api/orders/confirm-step', {
          method: 'POST',
          body: JSON.stringify({ confirmation_id: preview.confirmation_id }),
        });
      }

      const order = await apiFetch<OrderData>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
        }),
      });

      setPlacedPreviewIds((prev) => ({ ...prev, [preview.confirmation_id]: true }));
      setMood('happy');
      void refreshCart();
      setMessages((prev) => [
        ...prev,
        {
          id: `placed-${order.id}`,
          role: 'assistant',
          text: `Order confirmed from **${order.restaurantName ?? order.restaurant_name}**! Tracking live updates below.`,
          order,
        },
      ]);
    } catch (err) {
      setMood('warning');
      setNotice(err instanceof Error ? err.message : 'Could not place order. Please preview again.');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleClearChat = async () => {
    await apiFetch(`/api/chat/history?sessionId=${sessionId}`, { method: 'DELETE' }).catch(() => {});
    setMessages([]);
  };

  if (!user || !token) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center gap-4">
        <GenieMascot size={78} mood="happy" />
        <h2 className="text-2xl font-black">Meet Twiggy Genie</h2>
        <p className="max-w-sm text-sm text-[var(--text-muted)]">
          Sign in so Genie knows your city, diet, allergens, and budget — and enforces them strictly in code on every order.
        </p>
        <div className="flex gap-3">
          <Link href="/login" className="btn-3d-cream rounded-xl px-5 py-2.5 text-sm font-bold">
            Log in
          </Link>
          <Link href="/signup" className="btn-3d-orange rounded-xl px-5 py-2.5 text-sm font-bold">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex h-full min-h-0 ${compact ? 'flex-col' : 'flex-col lg:flex-row gap-5'}`}>
      {/* Main Chat Pane */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col glass-card rounded-3xl overflow-hidden">
        {!compact && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-soft)]">
            <div className="flex items-center gap-3">
              <GenieMascot size={46} mood={mood} />
              <div>
                <h2 className="font-black text-lg leading-tight">Twiggy Genie</h2>
                <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {user.city} · {user.diet}
                  {user.allergens.length > 0 ? ` · No ${user.allergens.join(', ')}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowToolTrace((v) => !v)}
                aria-label="Toggle tool call trace"
                aria-pressed={showToolTrace}
                className={`rounded-xl px-2.5 py-2 text-[11px] font-bold transition ${
                  showToolTrace ? 'btn-3d-green' : 'btn-3d-cream text-[var(--text-muted)]'
                }`}
                title="Show or hide technical tool activity"
              >
                {showToolTrace ? 'Trace On' : 'Trace'}
              </button>
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                aria-label="Toggle voice output"
                className="btn-3d-cream rounded-xl p-2"
                title={voiceEnabled ? 'Voice reply on' : 'Voice reply off'}
              >
                {voiceEnabled ? <Volume2 className="h-4 w-4 text-[#F26419]" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                aria-label="Clear chat history"
                className="btn-3d-cream rounded-xl p-2"
                title="Clear conversation"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 && (
            <div className="py-6 text-center space-y-4">
              <GenieMascot size={compact ? 56 : 72} mood="happy" className="mx-auto" />
              <div>
                <h3 className="font-black text-xl">What are you craving, {user.name.split(' ')[0]}?</h3>
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  Tell me in English or Hinglish — I&apos;ll check safety, show a preview, and never order without your &ldquo;yes&rdquo;.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                {usualLabel && (
                  <button
                    type="button"
                    onClick={() => sendMessage(`Order my usual: ${usualLabel}`)}
                    className="btn-3d-green rounded-full px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Your usual?
                  </button>
                )}
                {DEFAULT_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="btn-3d-cream rounded-full px-3.5 py-2 text-xs font-semibold"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`max-w-[90%] sm:max-w-[82%] space-y-2`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#16423C] text-white rounded-br-md shadow-sm'
                      : msg.isError
                        ? 'bg-amber-50 border border-amber-300 text-amber-900 rounded-bl-md dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-soft)] rounded-bl-md shadow-sm'
                  }`}
                >
                  {msg.text || (streaming ? (
                    <span className="inline-flex items-center gap-1.5 py-1">
                      <span className="h-2 w-2 rounded-full bg-[#F26419] animate-bounce" />
                      <span className="h-2 w-2 rounded-full bg-[#F26419] animate-bounce [animation-delay:120ms]" />
                      <span className="h-2 w-2 rounded-full bg-[#F26419] animate-bounce [animation-delay:240ms]" />
                    </span>
                  ) : '')}
                </div>

                {showToolTrace && msg.toolCalls && msg.toolCalls.length > 0 && (
                  <ToolCallTrace traces={msg.toolCalls} />
                )}

                {msg.dishes && msg.dishes.length > 0 && !compact && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {msg.dishes.map((dish) => (
                      <DishCard
                        key={dish.id}
                        dish={dish}
                        onAdd={handleQuickAdd}
                        adding={addingId === dish.id}
                      />
                    ))}
                  </div>
                )}

                {msg.preview && (
                  <div className="glass-card rounded-2xl p-4 border-2 border-[#F26419]/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-black text-base flex items-center gap-1.5">
                        <ShoppingBag className="h-4 w-4 text-[#F26419]" />
                        Order Preview
                      </h4>
                      <span className="text-xs font-mono text-[var(--text-muted)]">
                        #{msg.preview.confirmation_id.slice(0, 8)}
                      </span>
                    </div>
                    <ul className="text-xs space-y-1">
                      {msg.preview.summary.items.map((item) => (
                        <li key={item.dish_id} className="flex justify-between">
                          <span>
                            {item.quantity}× {item.name}
                          </span>
                          <span className="font-semibold">₹{item.line_total}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="border-t border-[var(--border-soft)] pt-2 flex justify-between text-sm font-black">
                      <span>Total (incl. ₹{msg.preview.summary.delivery_fee} delivery)</span>
                      <span className="text-[#16423C] dark:text-emerald-300">
                        ₹{msg.preview.summary.total_amount}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Deliver to: {msg.preview.delivery_address} · ETA ~{msg.preview.summary.estimated_eta_minutes ?? 25} min
                    </p>
                    {msg.preview.requires_second_confirmation && (
                      <div className="flex items-start gap-2 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 p-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>Total exceeds ₹2,000 — requires TWO separate confirmations!</span>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {placedPreviewIds[msg.preview.confirmation_id] ? (
                        <span className="rounded-xl bg-emerald-100 dark:bg-emerald-950/60 px-4 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          Order Placed
                        </span>
                      ) : (
                        <>
                          {(!msg.preview.requires_second_confirmation ||
                            confirmStepById[msg.preview.confirmation_id] !== 'second') && (
                            <button
                              type="button"
                              disabled={confirmingId === msg.preview.confirmation_id}
                              onClick={() => void handleDirectConfirm(msg.preview!, false)}
                              className="btn-3d-orange flex-1 rounded-xl py-2.5 px-4 text-xs font-bold disabled:opacity-50"
                            >
                              {confirmingId === msg.preview.confirmation_id
                                ? 'Confirming…'
                                : msg.preview.requires_second_confirmation
                                  ? 'Step 1: Confirm Order'
                                  : 'Yes, Confirm Order'}
                            </button>
                          )}
                          {msg.preview.requires_second_confirmation &&
                            confirmStepById[msg.preview.confirmation_id] === 'second' && (
                              <button
                                type="button"
                                disabled={confirmingId === msg.preview.confirmation_id}
                                onClick={() => void handleDirectConfirm(msg.preview!, true)}
                                className="btn-3d-green flex-1 rounded-xl py-2.5 px-4 text-xs font-bold disabled:opacity-50"
                              >
                                {confirmingId === msg.preview.confirmation_id
                                  ? 'Placing order…'
                                  : 'Step 2: Final Confirm & Place'}
                              </button>
                            )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {msg.order && <OrderTimeline order={msg.order} compact={compact} />}
              </div>
            </motion.div>
          ))}
          <div ref={endRef} />
        </div>

        {notice && (
          <div className="mx-4 mb-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 sm:p-4 border-t border-[var(--border-soft)] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label="Voice input"
            className={`btn-3d-cream h-11 w-11 shrink-0 rounded-2xl inline-flex items-center justify-center ${
              listening ? 'ring-2 ring-[#F26419] text-[#F26419]' : ''
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask for veg biryani, make it two, or track order…"
            className="flex-1 h-11 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-4 text-sm outline-none focus:ring-2 focus:ring-[#F26419]/50"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            aria-label="Send message"
            className="btn-3d-orange h-11 px-4 rounded-2xl inline-flex items-center gap-1.5 text-sm font-bold disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      {/* Live Cart Panel (Full-page view) */}
      {!compact && (
        <aside className="w-full lg:w-80 shrink-0 glass-card rounded-3xl p-5 flex flex-col gap-4 h-fit lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-base flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-[#F26419]" />
              Live Cart
            </h3>
            <span className="rounded-full bg-[#16423C] text-white px-2.5 py-0.5 text-xs font-bold">
              {cart?.item_count ?? 0} items
            </span>
          </div>

          {!cart || cart.items.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center">
              Your cart is empty. Ask Genie or add dishes from Explore!
            </p>
          ) : (
            <>
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {cart.restaurant_name} · ~{cart.estimated_eta_minutes ?? 25} min ETA
              </div>
              <ul className="space-y-2.5 text-sm">
                {cart.items.map((item) => (
                  <li key={item.dish_id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{item.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.quantity} × ₹{item.unit_price}
                      </p>
                    </div>
                    <span className="font-bold shrink-0">₹{item.line_total}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-[var(--border-soft)] pt-3 space-y-1 text-sm">
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Delivery</span>
                  <span>{cart.delivery_fee === 0 ? 'Free' : `₹${cart.delivery_fee}`}</span>
                </div>
                <div className="flex justify-between font-black text-base pt-1">
                  <span>Total</span>
                  <span>₹{cart.total_amount}</span>
                </div>
              </div>
              <button
                type="button"
                disabled={previewBusy}
                onClick={() => void handleDirectPreview()}
                className="btn-3d-orange w-full rounded-2xl py-3 text-sm font-bold disabled:opacity-50"
              >
                {previewBusy ? 'Creating Preview…' : 'Preview Order'}
              </button>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
