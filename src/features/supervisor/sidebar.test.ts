// Plan 012: the collapsible supervisor sidebar reads its state from a cookie value (AC16).
import { describe, expect, it } from 'vitest';
import { isSidebarCollapsed } from './index';

describe('AC16: isSidebarCollapsed', () => {
  it('AC16: only the value "collapsed" collapses the sidebar', () => {
    expect(isSidebarCollapsed('collapsed')).toBe(true);
  });

  it.each([undefined, '', 'open', 'Collapsed', 'true'])(
    'AC16: %j keeps the sidebar open',
    (value) => {
      expect(isSidebarCollapsed(value)).toBe(false);
    },
  );
});
