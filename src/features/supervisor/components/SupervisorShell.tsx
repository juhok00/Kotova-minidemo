'use client';

import { useId, useState, type ReactNode } from 'react';
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from '../sidebar';

const YEAR_SECONDS = 60 * 60 * 24 * 365;

/** A chevron that points left (into the page) when the menu is open, right when collapsed. */
function Arrow({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12.5 4.5 7 10l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Layout D with a collapsible side menu. On wide screens the menu is one window high and stays
 * in place (sticky) while the page scrolls, so its bottom buttons are always visible; the arrow
 * collapses it to a narrow strip. On narrow screens the menu sits above the content as before.
 */
export function SupervisorShell({
  initialCollapsed,
  sidebar,
  children,
}: {
  initialCollapsed: boolean;
  sidebar: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const menuId = useId();

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? SIDEBAR_COLLAPSED : 'open'}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  }

  return (
    // The column width and the menu's opacity animate together (motion-reduce turns it off). The
    // vertical padding never changes, so the arrow stays at the same height in both states.
    <div
      className={`min-h-screen md:grid md:transition-[grid-template-columns] md:duration-300 md:ease-in-out motion-reduce:transition-none ${collapsed ? 'md:grid-cols-[3rem_1fr]' : 'md:grid-cols-[15rem_1fr]'}`}
    >
      <aside
        className={`flex flex-col gap-2 overflow-hidden bg-slate-900 py-4 text-slate-300 transition-[padding] duration-300 ease-in-out motion-reduce:transition-none md:sticky md:top-0 md:h-dvh ${collapsed ? 'px-4 md:px-2' : 'px-4'}`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-controls={menuId}
          aria-label={collapsed ? 'Avaa valikko' : 'Pienennä valikko'}
          title={collapsed ? 'Avaa valikko' : 'Pienennä valikko'}
          className="hidden h-8 w-8 items-center justify-center self-end rounded-md text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 md:flex"
        >
          <Arrow collapsed={collapsed} />
        </button>
        {/* Fixed width, so the text does not rewrap while the column animates; invisible (not
            removed) when collapsed, which also takes it out of the tab order. */}
        <div
          id={menuId}
          className={`flex min-h-0 flex-1 flex-col gap-4 transition-[opacity,visibility] duration-200 motion-reduce:transition-none md:w-52 ${collapsed ? 'md:invisible md:opacity-0' : 'md:visible md:opacity-100'}`}
        >
          {sidebar}
        </div>
      </aside>
      <main className="min-w-0 bg-slate-50 px-4 py-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}
