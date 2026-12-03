'use client';

import type { TourRole } from './steps';

// The intro and the tour live in the root layout; links elsewhere talk to them through window
// events, and the tour's progress is kept in sessionStorage so it survives page changes and the
// login, and ends when the browser tab is closed.

const OPEN_INTRO_EVENT = 'guide:open-intro';
const TOUR_CHANGED_EVENT = 'guide:tour-changed';
const TOUR_KEY = 'demo-tour';
const INTRO_SEEN_KEY = 'demo-intro-seen';

/** role null = started before login; the role is picked from the first page after it. */
export type TourState = { role: TourRole | null; stepId: string | null };

export function openIntro(): void {
  window.dispatchEvent(new Event(OPEN_INTRO_EVENT));
}

export function onOpenIntro(listener: () => void): () => void {
  window.addEventListener(OPEN_INTRO_EVENT, listener);
  return () => window.removeEventListener(OPEN_INTRO_EVENT, listener);
}

/** True the first time in this browser session; marks the intro as seen. */
export function takeFirstIntroVisit(): boolean {
  if (sessionStorage.getItem(INTRO_SEEN_KEY)) return false;
  sessionStorage.setItem(INTRO_SEEN_KEY, '1');
  return true;
}

export function readTourRaw(): string | null {
  return sessionStorage.getItem(TOUR_KEY);
}

export function parseTour(raw: string | null): TourState | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TourState;
  } catch {
    return null;
  }
}

/** Saves the tour state (null ends the tour) and tells the overlay. */
export function writeTour(state: TourState | null): void {
  if (state) sessionStorage.setItem(TOUR_KEY, JSON.stringify(state));
  else sessionStorage.removeItem(TOUR_KEY);
  window.dispatchEvent(new Event(TOUR_CHANGED_EVENT));
}

export function startTour(): void {
  writeTour({ role: null, stepId: null });
}

export function onTourChanged(listener: () => void): () => void {
  window.addEventListener(TOUR_CHANGED_EVENT, listener);
  return () => window.removeEventListener(TOUR_CHANGED_EVENT, listener);
}
