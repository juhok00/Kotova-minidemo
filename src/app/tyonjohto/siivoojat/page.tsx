import { getMatchingWorkers } from '@/features/assignment';
import { requireRole } from '@/features/auth';
import { CleanerTable, cleanerOverview } from '@/features/cleaners';

export default async function CleanersPage() {
  await requireRole('supervisor');
  const now = new Date();
  const cleaners = (await getMatchingWorkers()).map((worker) => cleanerOverview(worker, now));
  return (
    <>
      <h1 className="text-2xl font-semibold">Siivoojat</h1>
      <p className="text-sm text-slate-600">
        Nollatuntisopimuksella oleva siivooja määrätään vain, kun hän on ilmoittautunut varalle, tai poikkeuksena, jolle
        kirjataan perustelu (esimerkiksi suostumus puhelimessa).
      </p>
      <CleanerTable cleaners={cleaners} />
    </>
  );
}
