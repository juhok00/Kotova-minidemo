import Link from 'next/link';
import { withReturnPath } from '@/shared/navigation';
import type { PlacedItem } from '../layout';

const TONES: Readonly<Record<PlacedItem['tone'], string>> = {
  shift: 'border border-sky-400 bg-sky-100 text-sky-950 hover:bg-sky-200',
  request:
    'border-2 border-orange-500 bg-orange-50 font-semibold text-orange-900 hover:bg-orange-100',
  nofit: 'border-2 border-red-600 bg-red-50 font-semibold text-red-900 hover:bg-red-100',
  reserve: 'border border-dashed border-green-600 bg-green-50/70 text-green-900',
};

/**
 * One block in the week grid. Hovering or focusing it shows a card with the details; the card's
 * text is also part of the block, so screen readers get it without hovering. Blocks in the last
 * columns open their card to the left, and with `openUpwards` above the block, so it stays visible.
 */
export function CalendarBlock({
  item,
  alignRight,
  openUpwards = false,
  returnPath,
}: {
  item: PlacedItem;
  alignRight: boolean;
  openUpwards?: boolean;
  /** The calendar URL, so the detail page can link back to it. */
  returnPath: string | null;
}) {
  const style = {
    top: `${item.topPercent}%`,
    height: `${item.heightPercent}%`,
    left: `calc(${item.leftPercent}% + 2px)`,
    width: `calc(${item.widthPercent}% - 4px)`,
  };
  const layer = item.tone === 'reserve' ? 'z-0' : 'z-10';
  const classes = `group absolute ${layer} overflow-visible rounded px-1 py-0.5 text-[11px] leading-tight focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-sky-700 hover:z-30 ${TONES[item.tone]}`;
  const body = (
    <>
      <span className="block truncate">{item.title}</span>
      {item.subtitle && (
        <span className="block truncate font-normal opacity-80">{item.subtitle}</span>
      )}
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-40 hidden w-60 rounded-md bg-slate-900 p-2 text-xs font-normal text-white shadow-lg group-hover:block group-focus:block ${
          alignRight ? 'right-0' : 'left-0'
        } ${openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'}`}
      >
        <span className="block font-semibold">{item.title}</span>
        {/* The lines are a fixed list per item and may repeat, so the index is the stable key. */}
        {item.details.map((line, index) => (
          <span key={index} className="block">
            {line}
          </span>
        ))}
      </span>
    </>
  );
  if (!item.href) {
    return (
      <div tabIndex={0} className={classes} style={style}>
        {body}
      </div>
    );
  }
  return (
    <Link href={withReturnPath(item.href, returnPath)} className={classes} style={style}>
      {body}
    </Link>
  );
}
