// Public interface of the access domain. The proxy imports ./gate and ./token directly, so the
// server action and the client form stay out of its bundle.
export { submitAccessCode, type AccessFormState } from './actions';
export { AccessForm } from './components/AccessForm';
export {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE_SECONDS,
  ACCESS_PATH,
  accessRedirect,
  isAccessPath,
} from './gate';
export { accessToken, tokensMatch } from './token';
