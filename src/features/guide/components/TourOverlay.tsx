'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { resetDemo } from '@/features/demo';
import { Button } from '@/shared/ui';
import {
  nextStep,
  roleForPath,
  stepById,
  stepMatchesPath,
  tourSteps,
  type TourRole,
  type TourStep,
} from '../steps';
import { onTourChanged, readTourRaw, parseTour, writeTour } from '../store';

const HIGHLIGHT_CLASS = 'tour-highlight';
const FIND_RETRIES = 10;
const FIND_DELAY_MS = 150;

function advance(role: TourRole, step: TourStep) {
  const next = nextStep(role, step.id);
  writeTour(next ? { role, stepId: next.id } : null);
}

/**
 * Highlights the step's element on its page. The element may appear a moment after a page
 * change, so it is looked up a few times before giving up (the card still shows the text).
 */
function useHighlight(role: TourRole | null, step: TourStep | null, active: boolean) {
  useEffect(() => {
    if (!role || !step || !active) return;
    let element: Element | null = null;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const onClick = () => advance(role, step);

    function find() {
      element = document.querySelector(`[data-tour="${step!.target}"]`);
      if (!element) {
        if (++tries < FIND_RETRIES) timer = setTimeout(find, FIND_DELAY_MS);
        return;
      }
      element.classList.add(HIGHLIGHT_CLASS);
      element.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (step!.advanceOnClick) element.addEventListener('click', onClick);
    }
    find();

    return () => {
      clearTimeout(timer);
      element?.classList.remove(HIGHLIGHT_CLASS);
      element?.removeEventListener('click', onClick);
    };
  }, [role, step, active]);
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section
      aria-label="Opastettu kierros"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-40 flex w-[min(24rem,calc(100%-2rem))] flex-col gap-3 rounded-lg border border-orange-300 bg-white p-4 shadow-xl"
    >
      {children}
    </section>
  );
}

/** The guided tour's card and highlight. Renders nothing when no tour is running. */
export function TourOverlay() {
  const pathname = usePathname();
  // The stored string is the snapshot (stable between changes); the server has no tour.
  const raw = useSyncExternalStore(onTourChanged, readTourRaw, () => null);
  const tour = parseTour(raw);

  // A tour started before login gets its role from the first page after the login.
  useEffect(() => {
    if (!tour || tour.role) return;
    const role = roleForPath(pathname);
    if (role) writeTour({ role, stepId: tourSteps(role)[0].id });
  }, [tour, pathname]);

  const role = tour?.role ?? null;
  const step = role && tour?.stepId ? stepById(role, tour.stepId) : null;
  const onPage = step ? stepMatchesPath(step, pathname) : false;
  useHighlight(role, step, onPage);

  if (!tour) return null;
  const end = () => writeTour(null);

  if (!role || !step) {
    return (
      <Card>
        <p className="font-semibold">Opastettu kierros</p>
        <p className="text-sm text-slate-700">
          Kirjaudu sisään demotunnuksella. Työvuorosuunnittelija näkee pyyntöjen jonon ja siivoojat,
          asiakas omat siivouksensa. Kierros jatkuu kirjautumisen jälkeen.
        </p>
        <div>
          <Button variant="secondary" onClick={end}>
            Lopeta kierros
          </Button>
        </div>
      </Card>
    );
  }

  const steps = tourSteps(role);
  const index = steps.findIndex((item) => item.id === step.id);
  const isLast = index === steps.length - 1;

  return (
    <Card>
      <p className="text-xs font-medium text-orange-700">
        Vaihe {index + 1} / {steps.length}
      </p>
      <p className="font-semibold">{step.title}</p>
      <p className="text-sm text-slate-700">{step.text}</p>
      {!onPage && (
        <p className="text-sm">
          Tämä vaihe on toisella sivulla.{' '}
          {!step.prefix && (
            <Link href={step.path} className="font-medium text-sky-800 underline">
              Siirry sinne
            </Link>
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {step.offersReset && (
          // The tour's own reset button skips the confirmation: the step text already says what
          // it does, and the tour continues from the next step after the reload.
          <form action={resetDemo} onSubmit={() => advance(role, step)}>
            <Button type="submit">Palauta demodata</Button>
          </form>
        )}
        <Button
          variant={step.offersReset ? 'secondary' : 'primary'}
          onClick={() => advance(role, step)}
        >
          {isLast ? 'Valmis' : step.offersReset ? 'Jatka ilman palautusta' : 'Seuraava'}
        </Button>
        {!isLast && (
          <Button variant="secondary" onClick={end}>
            Ohita kierros
          </Button>
        )}
      </div>
    </Card>
  );
}
