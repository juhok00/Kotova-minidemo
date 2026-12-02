import Link from 'next/link';
import { formatTimeRange } from '@/features/bookings';
import type { ShiftOfDay } from '@/features/cleaners';

export function TodayTable({
  shifts,
  isToday = true,
}: {
  shifts: readonly ShiftOfDay[];
  isToday?: boolean;
}) {
  if (shifts.length === 0) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white p-4 text-slate-600">
        {isToday ? 'Ei vuoroja tänään.' : 'Ei vuoroja tänä päivänä.'}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Aika
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Siivooja
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Kohde
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Alue
            </th>
          </tr>
        </thead>
        <tbody>
          {shifts.map((shift) => (
            <tr
              key={`${shift.workerId}-${shift.bookingId}`}
              className="border-t border-slate-200 hover:bg-slate-50"
            >
              <td className="px-4 py-3 whitespace-nowrap">
                <Link
                  href={`/tyonjohto/varaukset/${shift.bookingId}`}
                  className="font-medium text-sky-800 underline"
                >
                  {formatTimeRange(shift.range)}
                </Link>
              </td>
              <td className="px-4 py-3">{shift.workerName}</td>
              <td className="px-4 py-3">{shift.siteName}</td>
              <td className="px-4 py-3 text-slate-600">{shift.area}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
