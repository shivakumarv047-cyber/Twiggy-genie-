'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ChatExperience } from './ChatExperience';
import { GenieMascot } from './GenieMascot';

export function FloatingGenieLauncher() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (pathname === '/chat') return null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="fixed bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-md h-[70vh] max-h-[620px] glass-card rounded-3xl overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-soft)] bg-[#16423C] text-white">
              <div className="flex items-center gap-2">
                <GenieMascot size={34} mood="happy" />
                <div>
                  <p className="text-sm font-bold leading-tight">Twiggy Genie</p>
                  <p className="text-[11px] text-emerald-100/80">Your safe AI food companion</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Link
                  href="/chat"
                  onClick={() => setOpen(false)}
                  aria-label="Open full-page Genie chat"
                  className="p-2 rounded-xl hover:bg-white/15 transition"
                >
                  <Maximize2 className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Genie chat drawer"
                  className="p-2 rounded-xl hover:bg-white/15 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <ChatExperience compact />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Twiggy Genie' : 'Ask Twiggy Genie'}
        className="fixed bottom-5 right-5 z-50 btn-3d-green rounded-full p-2.5 pr-4 flex items-center gap-2 shadow-xl"
      >
        <GenieMascot size={38} mood={open ? 'thinking' : 'idle'} />
        <span className="text-sm font-extrabold hidden sm:inline">
          {open ? 'Hide' : 'Ask Genie'}
        </span>
      </motion.button>
    </>
  );
}
