import { getMatchingWorkers } from '@/features/assignment';
import { requireRole } from '@/features/auth';
import { CleanerTable, cleanerOverview, getRegularVisitCounts } from '@/features/cleaners';

export default async function CleanersPage() {
  await requireRole('supervisor');
  const now = new Date();
  const [workers, regularVisitCounts] = await Promise.all([
    getMatchingWorkers(),
    getRegularVisitCounts(),
  ]);
  const cleaners = workers.map((worker) => cleanerOverview(worker, now));
  return (
    <>
      <h1 className="text-2xl font-semibold">Siivoojat</h1>
      <p className="text-sm text-slate-600">
        Nollatuntisopimuksella oleva siivooja määrätään vain, kun hän on ilmoittautunut varalle, tai
        poikkeuksena, jolle kirjataan perustelu (esimerkiksi suostumus puhelimessa).
      </p>
      <CleanerTable cleaners={cleaners} regularVisitCounts={regularVisitCounts} />
    </>
  );
}
