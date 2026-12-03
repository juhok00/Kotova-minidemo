import { GuideLinks } from '@/features/guide';
import { Button } from '@/shared/ui';
import { signOut } from '../actions';

/** Header for logged-in pages: app name, who is logged in, and logout. */
export function AppHeader({
  title,
  userLabel,
  wide = false,
}: {
  title: string;
  userLabel: string | null;
  /** Match the wider supervisor pages. */
  wide?: boolean;
}) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div
        className={`mx-auto flex w-full ${wide ? 'max-w-6xl' : 'max-w-4xl'} flex-wrap items-center justify-between gap-3 px-6 py-3`}
      >
        <p className="font-semibold">{title}</p>
        <div className="flex items-center gap-3 text-sm">
          <GuideLinks appearance="header" />
          {userLabel && <span className="text-slate-600">{userLabel}</span>}
          <form action={signOut}>
            <Button type="submit" variant="secondary">
              Kirjaudu ulos
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
