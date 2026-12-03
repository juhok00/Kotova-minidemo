/** Who the tour is for; decided by the page the visitor is on after logging in. */
export type TourRole = 'supervisor' | 'customer';

export type TourStep = {
  id: string;
  /** The step shows on this page; with `prefix`, on every page under it. */
  path: string;
  prefix?: boolean;
  /** The element with data-tour="<target>" is highlighted (the first one on the page). */
  target: string;
  title: string;
  text: string;
  /** The visitor moves on by clicking the highlighted link, which also opens the next page. */
  advanceOnClick?: boolean;
  /** The step offers "Palauta demodata" (without the confirmation popup). */
  offersReset?: boolean;
};

const SUPERVISOR_STEPS: readonly TourStep[] = [
  {
    id: 'reset',
    path: '/tyonjohto',
    target: 'reset-demo',
    title: 'Aloita tuoreella demodatalla',
    text: 'Esimerkkitilanteet rakennetaan palautushetken ympärille. Palauta demodata, niin kierros näyttää ne suunnitellusti, tai jatka nykyisillä tiedoilla.',
    offersReset: true,
  },
  {
    id: 'queue',
    path: '/tyonjohto',
    target: 'queue',
    title: 'Avoimet muutospyynnöt',
    text: 'Asiakkaiden pyynnöt kiireellisyyden mukaan. Alle 24 tunnin päässä alkavat ovat lyhyellä varoitusajalla. Sopivia-sarake kertoo, moniko siivooja täyttää kaikki ehdot.',
  },
  {
    id: 'open-request',
    path: '/tyonjohto',
    target: 'queue-open',
    title: 'Avaa pyyntö',
    text: 'Avaa ensimmäinen pyyntö korostetusta linkistä.',
    advanceOnClick: true,
  },
  {
    id: 'ranking',
    path: '/tyonjohto/pyynnot/',
    prefix: true,
    target: 'ranking',
    title: 'Siivoojat järjestyksessä',
    text: 'Kaikki ehdot täyttävät siivoojat pisteiden mukaan, ja vakiosiivooja on aina ensimmäisenä. Hiiren leijuttaminen pistepalkin päällä näyttää, mistä pisteet tulevat.',
  },
  {
    id: 'exceptions',
    path: '/tyonjohto/pyynnot/',
    prefix: true,
    target: 'exceptions',
    title: 'Kun kukaan ei sovi',
    text: 'Lähes sopivat siivoojat näkyvät syineen. Työnjohtaja voi ohittaa ehdon perustellen, ehdottaa asiakkaalle vapaita aikoja tai hylätä pyynnön perustellen. Kaikki kirjataan tapahtumiin.',
  },
  {
    id: 'open-calendar',
    path: '/tyonjohto',
    prefix: true,
    target: 'nav-calendar',
    title: 'Kalenteri',
    text: 'Avaa kalenteri korostetusta linkistä.',
    advanceOnClick: true,
  },
  {
    id: 'calendar',
    path: '/tyonjohto/kalenteri',
    target: 'calendar',
    title: 'Kuukausi yhdellä silmäyksellä',
    text: 'Kalenterista näkee siivoojien vuorot päivittäin. Paina jotakin päivää, niin sen viikko avautuu tarkemmin. Kierros on valmis: kokeile seuraavaksi asiakkaan näkymää.',
  },
];

const CUSTOMER_STEPS: readonly TourStep[] = [
  {
    id: 'sites',
    path: '/asiakas',
    target: 'sites',
    title: 'Kohteet',
    text: 'Asiakas näkee kohteensa ja kotikohteen vakiosiivoojan etunimen. Muita siivoojatietoja asiakas ei näe.',
  },
  {
    id: 'request-change',
    path: '/asiakas',
    target: 'request-change',
    title: 'Pyydä muutosta',
    text: 'Tulevat siivoukset näkyvät listana. Avaa muutospyyntö korostetusta linkistä.',
    advanceOnClick: true,
  },
  {
    id: 'change-form',
    path: '/asiakas/pyynnot/uusi',
    target: 'change-form',
    title: 'Muutospyyntö',
    text: 'Siirrä siivous, muuta kestoa tai tehtäviä, tai jätä vakiokäynti väliin. Pyyntö menee työnjohdon jonoon. Kierros on valmis.',
  },
];

/** The role's steps in order. */
export function tourSteps(role: TourRole): readonly TourStep[] {
  return role === 'supervisor' ? SUPERVISOR_STEPS : CUSTOMER_STEPS;
}

/** The step with this id, or null. */
export function stepById(role: TourRole, id: string): TourStep | null {
  return tourSteps(role).find((step) => step.id === id) ?? null;
}

/** The step after this one, or null after the last step or for an unknown id. */
export function nextStep(role: TourRole, id: string): TourStep | null {
  const steps = tourSteps(role);
  const index = steps.findIndex((step) => step.id === id);
  return index === -1 ? null : (steps[index + 1] ?? null);
}

/** Whether the step belongs on this page. */
export function stepMatchesPath(step: TourStep, pathname: string): boolean {
  return step.prefix ? pathname.startsWith(step.path) : pathname === step.path;
}

/** The tour role for a page, or null before login. */
export function roleForPath(pathname: string): TourRole | null {
  if (pathname === '/tyonjohto' || pathname.startsWith('/tyonjohto/')) return 'supervisor';
  if (pathname === '/asiakas' || pathname.startsWith('/asiakas/')) return 'customer';
  return null;
}
