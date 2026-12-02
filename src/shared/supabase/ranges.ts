/** A half-open time range, the same shape the matching domain uses. */
export type ParsedRange = { start: Date; end: Date };

// Postgres tstzrange text, e.g. ["2026-11-18 07:00:00+00","2026-11-18 10:00:00+00")
const RANGE_PATTERN = /^[[(]"?([^",]+)"?,"?([^",]+)"?[\])]$/;

function parsePostgresTimestamp(text: string): Date {
  // '2026-11-18 07:00:00+00' -> '2026-11-18T07:00:00+00:00' (ISO 8601 for Date)
  const iso = text
    .trim()
    .replace(' ', 'T')
    .replace(/([+-]\d{2})$/, '$1:00');
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid timestamp in range: ${text}`);
  return date;
}

/** Parses a bounded tstzrange as returned by PostgREST. Throws on anything else. */
export function parseTstzRange(text: string): ParsedRange {
  const match = RANGE_PATTERN.exec(text.trim());
  if (!match) throw new Error(`Invalid tstzrange: ${text}`);
  return { start: parsePostgresTimestamp(match[1]), end: parsePostgresTimestamp(match[2]) };
}
