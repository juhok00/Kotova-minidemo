import type { CustomerSite } from '../types';

export function SiteList({ sites }: { sites: readonly CustomerSite[] }) {
  if (sites.length === 0) return <p className="text-slate-600">Ei kohteita.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {sites.map((site) => (
        <li key={site.id} className="rounded-md border border-slate-200 bg-white p-3">
          <p className="font-medium">{site.name}</p>
          <p className="text-sm text-slate-600">{site.address}</p>
          {site.regularFirstName && (
            <p className="mt-1 text-sm">Vakiosiivooja: {site.regularFirstName}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
