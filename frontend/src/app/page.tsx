'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Bot, Clock, Lock, ShieldCheck, Sparkles, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { GenieMascot } from '@/components/GenieMascot';
import { CITIES } from '@/lib/api';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Code-Enforced Safety',
    desc: 'Diet (veg, Jain, eggetarian, non-veg) and 7 allergens are blocked in code at add, preview, and place.',
  },
  {
    icon: Lock,
    title: 'Expiring Confirmations',
    desc: 'Single-use confirmation IDs tied to your exact cart hash — plus double confirmation above ₹2,000.',
  },
  {
    icon: Bot,
    title: 'MCP-Native Commerce',
    desc: 'Connect Claude Desktop, Cursor, or MCP Inspector directly to /mcp using your personal bearer token.',
  },
  {
    icon: Clock,
    title: 'Live Order Tracking',
    desc: 'Real-time SSE updates push PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED straight into chat.',
  },
];

export default function LandingPage() {
  return (
    <div className="space-y-16 py-6">
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-7 space-y-6"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 dark:bg-orange-950/60 px-3.5 py-1.5 text-xs font-extrabold text-[#F26419]">
            <Sparkles className="h-3.5 w-3.5" />
            120 Restaurants · 3,000 Dishes · 6 Cities
          </span>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">
            Order smarter with a{' '}
            <span className="text-[#F26419]">Genie</span> that actually checks your{' '}
            <span className="text-[#16423C] dark:text-emerald-300">allergies.</span>
          </h1>

          <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-xl leading-relaxed">
            Twiggy Genie is an original AI-first food ordering app powered by Google Gemini Flash and a remote Streamable HTTP MCP server. Chat naturally, preview safely, and watch your meal arrive live.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/chat"
              className="btn-3d-orange rounded-2xl px-6 py-3.5 text-sm font-extrabold inline-flex items-center gap-2"
            >
              Launch Genie Chat
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/restaurants"
              className="btn-3d-green rounded-2xl px-6 py-3.5 text-sm font-extrabold inline-flex items-center gap-2"
            >
              <UtensilsCrossed className="h-4 w-4" />
              Browse Restaurants
            </Link>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {CITIES.map((city) => (
              <Link
                key={city}
                href={`/restaurants?city=${encodeURIComponent(city)}`}
                className="rounded-full border border-[var(--border-soft)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold hover:border-[#F26419] transition"
              >
                {city}
              </Link>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="lg:col-span-5"
        >
          <div className="glass-card rounded-[2rem] p-6 sm:p-8 space-y-5 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <GenieMascot size={76} mood="happy" />
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                MCP Ready
              </span>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#16423C] text-white px-4 py-2.5">
                &ldquo;Order something spicy under ₹300, no peanuts, I&apos;m veg!&rdquo;
              </div>
              <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-[var(--bg-elevated)] border border-[var(--border-soft)] px-4 py-2.5 space-y-1.5">
                <p className="font-semibold">
                  Found 6 peanut-free spicy veg dishes under ₹300 with ETA under 30 min!
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Preview ready — reply <strong>Yes</strong> to place your order.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
              <span className="rounded-lg bg-orange-100/80 dark:bg-orange-950/50 px-2 py-1 text-orange-800 dark:text-orange-300">
                search_restaurants
              </span>
              <span className="rounded-lg bg-emerald-100/80 dark:bg-emerald-950/50 px-2 py-1 text-emerald-800 dark:text-emerald-300">
                preview_order
              </span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Feature Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {FEATURES.map((f, idx) => {
          const Icon = f.icon;
          return (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
              className="glass-card card-lift rounded-3xl p-5 space-y-3"
            >
              <div className="h-11 w-11 rounded-2xl bg-orange-100 dark:bg-orange-950/50 flex items-center justify-center text-[#F26419]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-black text-base">{f.title}</h3>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">{f.desc}</p>
            </motion.div>
          );
        })}
      </section>
    </div>
  );
}
