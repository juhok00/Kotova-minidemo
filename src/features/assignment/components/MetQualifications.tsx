import { QUALIFICATION_LABELS, type Qualification } from '@/features/matching';

/**
 * Green list item(s) for the site's required qualifications the cleaner holds, so the supervisor
 * sees at a glance that the permit is in order. Renders nothing when the site requires none.
 */
export function MetQualifications({
  qualifications,
}: {
  qualifications: readonly Qualification[];
}) {
  if (qualifications.length === 0) return null;
  return (
    <li className="font-medium text-green-800">
      Pätevyys kunnossa:{' '}
      {qualifications.map((qualification) => QUALIFICATION_LABELS[qualification]).join(', ')}
    </li>
  );
}
