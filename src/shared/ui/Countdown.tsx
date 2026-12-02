'use client';

import { useEffect, useState } from 'react';
import { formatTimeUntil } from '@/shared/time';

const TICK_MS = 30_000;

/**
 * 'alkaa 17 h 30 min kuluttua', kept up to date while the page is open. Starts from the
 * server's time so the first render matches, then follows the browser clock.
 */
export function Countdown({ target, serverNow }: { target: Date; serverNow: Date }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return <span>{formatTimeUntil(target, now)}</span>;
}
