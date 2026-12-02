import type { DashboardSummary } from '../dashboard';

const CARDS: ReadonlyArray<{ key: keyof DashboardSummary; label: string; tone: string }> = [
  { key: 'open', label: 'Avoimet pyynnöt', tone: 'text-slate-900' },
  { key: 'shortNotice', label: 'Lyhyt varoitusaika', tone: 'text-orange-700' },
  { key: 'noFit', label: 'Ei sopivaa siivoojaa', tone: 'text-red-700' },
  { key: 'shiftsToday', label: 'Vuoroja tänään', tone: 'text-slate-900' },
];

export function SummaryCards({ summary }: { summary: DashboardSummary }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {CARDS.map((card) => (
        <div key={card.key} className="rounded-lg border border-slate-200 bg-white p-4">
          <dt className="text-sm text-slate-600">{card.label}</dt>
          <dd
            className={`mt-1 text-3xl font-semibold ${summary[card.key] > 0 ? card.tone : 'text-slate-900'}`}
          >
            {summary[card.key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}
