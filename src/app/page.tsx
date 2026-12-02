import { redirect } from 'next/navigation';
import { getCurrentUser, LOGIN_PATH, ROLE_HOME } from '@/features/auth';

// The proxy already redirects '/'; this keeps the page correct on its own.
export default async function HomePage() {
  const user = await getCurrentUser();
  redirect(user ? ROLE_HOME[user.role] : LOGIN_PATH);
}
