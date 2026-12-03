/**
 * The fictional demo accounts created by ensure_demo_users() (plan 002). The passwords are public
 * on purpose: the login page offers them so evaluators can try every role.
 */
export const DEMO_USERS = [
  {
    label: 'Työvuorosuunnittelija',
    email: 'tyonjohtaja@siivousdemo.test',
    password: 'demo-tyonjohtaja',
  },
  { label: 'Asiakas 1', email: 'asiakas1@siivousdemo.test', password: 'demo-asiakas1' },
  { label: 'Asiakas 2', email: 'asiakas2@siivousdemo.test', password: 'demo-asiakas2' },
  // Plan 011: a household customer with a home on regular visits.
  { label: 'Kotiasiakas', email: 'asiakas3@siivousdemo.test', password: 'demo-asiakas3' },
] as const;
