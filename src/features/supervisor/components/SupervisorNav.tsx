'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  {
    href: '/tyonjohto',
    label: 'Jono',
    matches: ['/tyonjohto', '/tyonjohto/pyynnot', '/tyonjohto/varaukset'],
  },
  { href: '/tyonjohto/kalenteri', label: 'Kalenteri', matches: ['/tyonjohto/kalenteri'] },
  {
    href: '/tyonjohto/testikalenteri',
    label: 'Testikalenteri',
    matches: ['/tyonjohto/testikalenteri'],
  },
  { href: '/tyonjohto/siivoojat', label: 'Siivoojat', matches: ['/tyonjohto/siivoojat'] },
  { href: '/tyonjohto/tapahtumat', label: 'Tapahtumat', matches: ['/tyonjohto/tapahtumat'] },
] as const;

/** The Jono link also covers request and booking pages, which are opened from the queue. */
function isActive(pathname: string, matches: readonly string[]): boolean {
  return matches.some((base) =>
    base === '/tyonjohto'
      ? pathname === base
      : pathname === base || pathname.startsWith(`${base}/`),
  );
}

export function SupervisorNav({ openCount }: { openCount: number }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-row flex-wrap gap-1 md:flex-col">
      {LINKS.map((link) => {
        const active = isActive(pathname, link.matches);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-sky-400 ${
                active
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {link.label}
              {link.href === '/tyonjohto' && openCount > 0 && (
                <span
                  className="ml-auto rounded-full bg-orange-500 px-2 text-xs font-semibold text-white"
                  aria-label={`${openCount} avointa pyyntöä`}
                >
                  {openCount}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
