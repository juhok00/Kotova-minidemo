import Link from 'next/link';
import { backLink } from '@/shared/navigation';

/** "Takaisin ..." link to the page the user came from, or to the queue. */
export function BackLink({
  returnPath,
  className = 'font-medium text-sky-800 underline',
}: {
  /** Already validated with safeReturnPath. */
  returnPath: string | null;
  className?: string;
}) {
  const { href, label } = backLink(returnPath);
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}
