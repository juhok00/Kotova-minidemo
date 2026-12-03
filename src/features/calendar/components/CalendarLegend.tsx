export function CalendarLegend() {
  const swatch = 'inline-block h-3 w-4 rounded-sm align-middle';
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-slate-700" aria-label="Värien selitykset">
      <li>
        <span className={`${swatch} border border-sky-400 bg-sky-100`} aria-hidden="true" /> Vuoro
      </li>
      <li>
        <span className={`${swatch} border-2 border-orange-500 bg-orange-50`} aria-hidden="true" />{' '}
        Muutospyyntö (pyydetty uusi aika)
      </li>
      <li>
        <span className={`${swatch} border-2 border-red-600 bg-red-50`} aria-hidden="true" />{' '}
        Muutospyyntö, ei sopivaa siivoojaa
      </li>
      <li>
        <span
          className={`${swatch} border border-dashed border-green-600 bg-green-50`}
          aria-hidden="true"
        />{' '}
        Varalla
      </li>
    </ul>
  );
}
