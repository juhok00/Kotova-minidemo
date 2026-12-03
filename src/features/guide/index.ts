// Public interface of the guide domain: the project introduction and the guided tour.
export { GuideLinks } from './components/GuideLinks';
export { IntroDialog } from './components/IntroDialog';
export { TourOverlay } from './components/TourOverlay';
export { nextStep, roleForPath, stepById, stepMatchesPath, tourSteps } from './steps';
export type { TourRole, TourStep } from './steps';
