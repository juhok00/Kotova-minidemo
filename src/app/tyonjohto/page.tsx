import { AppHeader, requireRole } from '@/features/auth';

// Placeholder until plan 005 builds the supervisor view.
export default async function SupervisorPage() {
  const user = await requireRole('supervisor');

  return (
    <>
      <AppHeader title="Työnjohto" userLabel={user.email} />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-6 py-10">
        <h1 className="text-2xl font-semibold">Työnjohto</h1>
        <p className="text-slate-700">Muutospyyntöjen jono tulee tähän seuraavassa vaiheessa.</p>
      </main>
    </>
  );
}
