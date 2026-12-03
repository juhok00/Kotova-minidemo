// Public interface of the auth domain. Other features and routes import from here only.
// (The proxy imports ./routing directly, so actions and components stay out of its bundle.)
export { signIn, signOut, type SignInState } from './actions';
export { AppHeader } from './components/AppHeader';
export { LoginForm } from './components/LoginForm';
export { getCurrentUser, requireRole, type CurrentUser } from './current-user';
export { DEMO_USERS } from './demo-users';
export {
  AUTO_RESET_NOTICE,
  AUTO_RESET_PARAM,
  ROLE_HOME,
  ROLES,
  roleFromClaims,
  type Role,
} from './roles';
export {
  LOGIN_PATH,
  ROLE_ERROR_PATH,
  authStateFromClaims,
  resolveRoute,
  type AuthState,
} from './routing';
export { parseLoginForm, type LoginFieldErrors, type LoginInput } from './schemas';
