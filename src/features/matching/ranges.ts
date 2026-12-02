import type { TimeRange } from './types';

export const MINUTE_MS = 60_000;

/** Half-open ranges overlap; touching ends (one ends when the other starts) do not. */
export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

export function rangeContains(outer: TimeRange, inner: TimeRange): boolean {
  return (
    outer.start.getTime() <= inner.start.getTime() && inner.end.getTime() <= outer.end.getTime()
  );
}

export function rangeMinutes(range: TimeRange): number {
  return (range.end.getTime() - range.start.getTime()) / MINUTE_MS;
}

/** Minutes of `range` that fall inside `window` (0 when they do not overlap). */
export function overlapMinutes(range: TimeRange, window: TimeRange): number {
  const start = Math.max(range.start.getTime(), window.start.getTime());
  const end = Math.min(range.end.getTime(), window.end.getTime());
  return Math.max(0, end - start) / MINUTE_MS;
}
