'use client';

import { ChevronDown, ChevronRight, Wrench, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { ToolTraceItem } from '@/lib/types';

export function ToolCallTrace({ traces }: { traces: ToolTraceItem[] }) {
  const [open, setOpen] = useState(false);
  if (!traces.length) return null;

  return (
    <div className="mt-2 rounded-xl border border-[var(--border-soft)] bg-black/[0.03] dark:bg-white/[0.04] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
      >
        <span className="inline-flex items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5 text-[#F26419]" />
          {traces.length} MCP tool {traces.length === 1 ? 'call' : 'calls'}
          <span className="opacity-70">
            ({traces.map((t) => t.toolName).join(', ')})
          </span>
        </span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="divide-y divide-[var(--border-soft)] border-t border-[var(--border-soft)]">
          {traces.map((t) => (
            <div key={t.id} className="p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#16423C] dark:text-emerald-300">
                  {t.isError ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  {t.toolName}
                </span>
                {t.durationMs !== undefined && (
                  <span className="text-[var(--text-muted)]">{t.durationMs}ms</span>
                )}
              </div>
              <pre className="overflow-x-auto rounded-lg bg-black/[0.05] dark:bg-black/40 p-2 font-mono text-[11px] leading-relaxed">
                args: {JSON.stringify(t.args, null, 2)}
              </pre>
              {t.result !== undefined && (
                <pre className="max-h-40 overflow-auto rounded-lg bg-black/[0.05] dark:bg-black/40 p-2 font-mono text-[11px] leading-relaxed">
                  {JSON.stringify(t.result, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
