'use client';

import { openIntro, startTour } from '../store';

const CLASSES = {
  menu: 'w-full rounded-md px-3 py-2 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400',
  header:
    'rounded-md px-2 py-1 text-sm font-medium text-sky-800 underline hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700',
} as const;

/** "Tietoa projektista" and "Opastettu kierros", for the supervisor menu or a page header. */
export function GuideLinks({ appearance }: { appearance: keyof typeof CLASSES }) {
  return (
    <>
      <button type="button" onClick={openIntro} className={CLASSES[appearance]}>
        Tietoa projektista
      </button>
      <button type="button" onClick={startTour} className={CLASSES[appearance]}>
        Opastettu kierros
      </button>
    </>
  );
}
