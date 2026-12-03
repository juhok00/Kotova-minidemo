/** Cookie that remembers a collapsed supervisor sidebar, read on the server to avoid a flash. */
export const SIDEBAR_COOKIE = 'supervisor_sidebar';
export const SIDEBAR_COLLAPSED = 'collapsed';

/** Only the exact value collapses the menu; anything else (or no cookie) keeps it open. */
export function isSidebarCollapsed(value: string | undefined): boolean {
  return value === SIDEBAR_COLLAPSED;
}
