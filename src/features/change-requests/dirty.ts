/** The change form's values, as the inputs hold them. */
export type FormValues = Readonly<Record<string, string | readonly string[]>>;

function sameValue(a: string | readonly string[] | undefined, b: typeof a): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    // Ticked tasks: the order of ticking does not matter.
    return a.length === b.length && a.every((item) => b.includes(item));
  }
  return a === b;
}

/** True when any field differs from its starting value, so leaving would lose the input. */
export function isDirty(initial: FormValues, current: FormValues): boolean {
  const keys = new Set([...Object.keys(initial), ...Object.keys(current)]);
  return [...keys].some((key) => !sameValue(initial[key], current[key]));
}
