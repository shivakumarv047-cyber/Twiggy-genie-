'use client';

import { motion } from 'framer-motion';

export type GenieMood = 'idle' | 'thinking' | 'happy' | 'warning';

export function GenieMascot({
  size = 56,
  mood = 'idle',
  className = '',
}: {
  size?: number;
  mood?: GenieMood;
  className?: string;
}) {
  const accent =
    mood === 'warning' ? '#EAB308' : mood === 'happy' ? '#22C55E' : '#F26419';

  return (
    <motion.div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      animate={{ y: mood === 'thinking' ? [0, -6, 0] : [0, -3, 0] }}
      transition={{
        duration: mood === 'thinking' ? 1.1 : 2.8,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      aria-label="Twiggy Genie mascot"
    >
      <svg viewBox="0 0 100 100" width={size} height={size} fill="none">
        <defs>
          <radialGradient id="tgGlow" cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor="#FFE1B3" stopOpacity="0.95" />
            <stop offset="65%" stopColor={accent} stopOpacity="0.92" />
            <stop offset="100%" stopColor="#16423C" stopOpacity="0.98" />
          </radialGradient>
        </defs>

        {/* Floating swirl tail */}
        <motion.path
          d="M50 92 C35 84, 34 72, 50 72 C66 72, 65 84, 50 92Z"
          fill="#16423C"
          animate={{ scaleX: [1, 1.08, 1] }}
          transition={{ duration: 2.2, repeat: Infinity }}
        />

        {/* Genie body */}
        <ellipse cx="50" cy="52" rx="28" ry="27" fill="url(#tgGlow)" />

        {/* Cute chef plume / turban crest */}
        <path
          d="M36 28 Q50 10 64 28 Q56 32 50 32 Q44 32 36 28Z"
          fill="#FFF8EE"
          stroke="#16423C"
          strokeWidth="2.5"
        />
        <circle cx="50" cy="21" r="5" fill="#F26419" stroke="#16423C" strokeWidth="2" />

        {/* Eyes */}
        <motion.ellipse
          cx="40"
          cy="50"
          rx="4"
          ry={mood === 'happy' ? 2.8 : 4.6}
          fill="#16423C"
          animate={{ scaleY: mood === 'thinking' ? [1, 0.25, 1] : [1, 1, 0.15, 1] }}
          transition={{ duration: mood === 'thinking' ? 0.9 : 3.8, repeat: Infinity }}
        />
        <motion.ellipse
          cx="60"
          cy="50"
          rx="4"
          ry={mood === 'happy' ? 2.8 : 4.6}
          fill="#16423C"
          animate={{ scaleY: mood === 'thinking' ? [1, 0.25, 1] : [1, 1, 0.15, 1] }}
          transition={{ duration: mood === 'thinking' ? 0.9 : 3.8, repeat: Infinity }}
        />
        <circle cx="41.5" cy="48.5" r="1.4" fill="#FFF" />
        <circle cx="61.5" cy="48.5" r="1.4" fill="#FFF" />

        {/* Smile */}
        {mood === 'warning' ? (
          <path d="M43 62 Q50 58 57 62" stroke="#16423C" strokeWidth="2.8" strokeLinecap="round" />
        ) : mood === 'thinking' ? (
          <circle cx="50" cy="61" r="3.2" fill="#16423C" />
        ) : (
          <path d="M40 59 Q50 68 60 59" stroke="#16423C" strokeWidth="2.8" strokeLinecap="round" />
        )}

        {/* Sparkles */}
        <motion.path
          d="M16 32 L18 26 L20 32 L26 34 L20 36 L18 42 L16 36 L10 34 Z"
          fill="#F6AE2D"
          animate={{ scale: [0.8, 1.2, 0.8], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
        <motion.path
          d="M82 26 L83.5 22 L85 26 L89 27.5 L85 29 L83.5 33 L82 29 L78 27.5 Z"
          fill="#F26419"
          animate={{ scale: [1.1, 0.7, 1.1], opacity: [1, 0.5, 1] }}
          transition={{ duration: 2.1, repeat: Infinity }}
        />
      </svg>
    </motion.div>
  );
}
