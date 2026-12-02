import type { ReactNode } from 'react';

type Tone = 'success' | 'error' | 'info';

const TONE_CLASSES: Readonly<Record<Tone, string>> = {
  success: 'border-green-300 bg-green-50 text-green-900',
  error: 'border-red-300 bg-red-50 text-red-900',
  info: 'border-sky-300 bg-sky-50 text-sky-900',
};

/** A short status message. Errors are announced immediately, others politely. */
export function Banner({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-md border p-3 text-sm ${TONE_CLASSES[tone]}`}
    >
      {children}
    </div>
  );
}
