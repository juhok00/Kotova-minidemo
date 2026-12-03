import { cookies } from 'next/headers';
import { requireRole, signOut } from '@/features/auth';
import { countOpenRequests } from '@/features/change-requests';
import { ResetDemoButton } from '@/features/demo';
import { GuideLinks } from '@/features/guide';
import {
  SIDEBAR_COOKIE,
  SupervisorNav,
  SupervisorShell,
  isSidebarCollapsed,
} from '@/features/supervisor';

/** Layout D: dark side menu on every supervisor page (above the content on narrow screens). */
export default async function SupervisorLayout({ children }: LayoutProps<'/tyonjohto'>) {
  const user = await requireRole('supervisor');
  const [openCount, cookieStore] = await Promise.all([countOpenRequests(), cookies()]);
  return (
    <SupervisorShell
      initialCollapsed={isSidebarCollapsed(cookieStore.get(SIDEBAR_COOKIE)?.value)}
      sidebar={
        <>
          <p className="px-3 text-base font-semibold text-white">Työvuorosuunnittelija</p>
          <nav aria-label="Päävalikko">
            <SupervisorNav openCount={openCount} />
          </nav>
          <div className="flex flex-col gap-1 border-t border-slate-800 pt-4 md:mt-auto">
            <GuideLinks appearance="menu" />
            <ResetDemoButton appearance="menu" />
            <form action={signOut}>
              <button
                type="submit"
                className="w-full rounded-md px-3 py-2 text-left text-sm text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                Kirjaudu ulos
              </button>
            </form>
            {user.email && (
              <p className="truncate px-3 pt-2 text-xs text-slate-500">{user.email}</p>
            )}
          </div>
        </>
      }
    >
      {children}
    </SupervisorShell>
  );
}
