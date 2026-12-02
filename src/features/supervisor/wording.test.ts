import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The UI renamed "ohitus" to "poikkeus" and "reservi" to "varalla" (plan 009). Code names stay
// English (`reserve_slots`, `override_assigned`), so any Finnish old word in source is UI text.
const SRC = join(__dirname, '..', '..');
const OLD_WORDS = /ohitu|ohituksella|ohitukset|ohitettavissa|reservi/i;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    const isSource = /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name);
    return isSource ? [path] : [];
  });
}

describe('UI wording (009)', () => {
  it('AC10: no source file under src uses "ohitus" or "reservi" wording', () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, index) => ({ file, line: index + 1, text: line }))
        .filter(({ text }) => OLD_WORDS.test(text)),
    );
    expect(offenders).toEqual([]);
  });
});
