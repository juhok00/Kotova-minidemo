'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Dialog } from '@/shared/ui';
import { INTRO_FOOTER, INTRO_SECTIONS, INTRO_TITLE } from '../introText';
import { onOpenIntro, openIntro, startTour, takeFirstIntroVisit } from '../store';

const LOGIN_PATH = '/kirjaudu';

/** The project introduction: opens by itself once per browser session on the login page. */
export function IntroDialog() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => onOpenIntro(() => setOpen(true)), []);

  useEffect(() => {
    // sessionStorage exists only in the browser, so this cannot be decided during rendering;
    // the open event goes through the same listener as the menu links.
    if (pathname === LOGIN_PATH && takeFirstIntroVisit()) openIntro();
  }, [pathname]);

  function beginTour() {
    setOpen(false);
    startTour();
  }

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={INTRO_TITLE} wide>
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-2 text-sm text-slate-700">
        {INTRO_SECTIONS.map((section) => (
          <section key={section.heading} className="flex flex-col gap-1.5">
            <h3 className="font-semibold text-slate-900">{section.heading}</h3>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets && (
              <ul className="ml-5 flex list-disc flex-col gap-1">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <p className="text-slate-600">{INTRO_FOOTER}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button onClick={beginTour}>Aloita opastettu kierros</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Sulje
        </Button>
      </div>
    </Dialog>
  );
}
