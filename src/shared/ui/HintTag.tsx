import type { ReactNode } from 'react';

const TONES = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-800',
  info: 'border-cyan-300 bg-cyan-50 text-cyan-900',
} as const;

/**
 * A small tag. With a hint, hovering or focusing it shows the extra text in a bubble; the hint is
 * also part of the accessible name, so screen readers get it without hovering.
 */
export function HintTag({
  children,
  hint,
  tone = 'neutral',
}: {
  children: ReactNode;
  hint?: string | null;
  tone?: keyof typeof TONES;
}) {
  const base = `mr-1 mb-1 inline-block rounded border px-1.5 text-xs ${TONES[tone]}`;
  if (!hint) return <span className={base}>{children}</span>;
  return (
    <span
      tabIndex={0}
      className={`group relative cursor-help focus-visible:outline-2 focus-visible:outline-sky-700 ${base}`}
    >
      {children}
      <span className="sr-only"> ({hint})</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block group-focus:block"
      >
        {hint}
      </span>
    </span>
  );
}
