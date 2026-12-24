'use client';

import { LogOut, MapPin, Menu, Moon, ShoppingBag, Sparkles, Sun, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from './AuthContext';
import { GenieMascot } from './GenieMascot';
import { useTheme } from './ThemeProvider';

const NAV_LINKS = [
  { href: '/restaurants', label: 'Explore' },
  { href: '/chat', label: 'Genie Chat' },
  { href: '/orders', label: 'Orders' },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, cart, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <nav
        className="mx-auto max-w-7xl glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3"
        aria-label="Primary"
      >
        <Link href="/" className="flex items-center gap-2 shrink-0 group">
          <GenieMascot size={36} mood="happy" />
          <div className="leading-none">
            <span className="font-black text-lg tracking-tight text-[#16423C] dark:text-emerald-300">
              Twiggy
            </span>
            <span className="font-black text-lg tracking-tight text-[#F26419] ml-1">
              Genie
            </span>
          </div>
        </Link>

        <div className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-[#16423C] text-white shadow-sm dark:bg-emerald-700'
                    : 'text-[var(--text-main)] hover:bg-orange-100/70 dark:hover:bg-white/10'
                }`}
              >
                {link.href === '/chat' && <Sparkles className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />}
                {link.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {user && (
            <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-orange-100/80 dark:bg-orange-950/50 px-3 py-1.5 text-xs font-semibold text-orange-800 dark:text-orange-300">
              <MapPin className="h-3.5 w-3.5" />
              {user.city}
            </span>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="btn-3d-cream h-9 w-9 rounded-xl inline-flex items-center justify-center"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              <Link
                href="/chat"
                className="btn-3d-cream relative h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold"
                aria-label="Open cart in Genie chat"
              >
                <ShoppingBag className="h-4 w-4 text-[#F26419]" />
                <span>{cart?.item_count ?? 0}</span>
              </Link>
              <Link
                href="/profile"
                className="hidden sm:inline-flex btn-3d-cream h-9 px-3 rounded-xl items-center gap-1.5 text-xs font-bold"
              >
                <User className="h-4 w-4 text-[#16423C] dark:text-emerald-300" />
                <span className="max-w-[90px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                className="hidden sm:inline-flex btn-3d-cream h-9 w-9 rounded-xl items-center justify-center text-[var(--text-muted)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link href="/login" className="btn-3d-cream rounded-xl px-3.5 py-2 text-xs font-bold">
                Log in
              </Link>
              <Link href="/signup" className="btn-3d-orange rounded-xl px-3.5 py-2 text-xs font-bold">
                Sign up
              </Link>
            </div>
          )}

          <button
            type="button"
            className="md:hidden btn-3d-cream h-9 w-9 rounded-xl inline-flex items-center justify-center"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="md:hidden mx-auto max-w-7xl mt-2 glass-card rounded-2xl p-3 flex flex-col gap-1.5">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold hover:bg-orange-100/70 dark:hover:bg-white/10"
            >
              {link.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold hover:bg-orange-100/70 dark:hover:bg-white/10"
              >
                Profile ({user.diet})
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                }}
                className="text-left rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                Log out
              </button>
            </>
          ) : (
            <div className="flex gap-2 pt-1">
              <Link href="/login" onClick={() => setMobileOpen(false)} className="btn-3d-cream flex-1 text-center rounded-xl py-2 text-xs font-bold">
                Log in
              </Link>
              <Link href="/signup" onClick={() => setMobileOpen(false)} className="btn-3d-orange flex-1 text-center rounded-xl py-2 text-xs font-bold">
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
