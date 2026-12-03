import Link from 'next/link';
import {
  AllEventsTable,
  EVENT_FILTERS,
  eventFilterKey,
  getAllEvents,
  getWorkerNames,
} from '@/features/assignment';
import { requireRole } from '@/features/auth';

export default async function EventsPage({ searchParams }: PageProps<'/tyonjohto/tapahtumat'>) {
  await requireRole('supervisor');
  const { tyyppi } = await searchParams;
  const active = eventFilterKey(tyyppi);
  const [events, workerNames] = await Promise.all([
    getAllEvents(EVENT_FILTERS[active].actions),
    getWorkerNames(),
  ]);
  const pageHref = (key: string) =>
    key === 'kaikki' ? '/tyonjohto/tapahtumat' : `/tyonjohto/tapahtumat?tyyppi=${key}`;
  return (
    <>
      <h1 className="text-2xl font-semibold">Tapahtumat</h1>
      <nav aria-label="Suodata tapahtumia" className="flex flex-wrap gap-2">
        {Object.entries(EVENT_FILTERS).map(([key, filter]) => (
          <Link
            key={key}
            href={pageHref(key)}
            aria-current={key === active ? 'page' : undefined}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              key === active
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </nav>
      <AllEventsTable events={events} workerNames={workerNames} returnPath={pageHref(active)} />
    </>
  );
}
