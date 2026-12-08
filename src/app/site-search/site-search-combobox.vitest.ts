import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Incomplete combobox/listbox markup fails WCAG 4.1.2. Keep search as a labeled
 * field + polite live region until a full listbox combobox lands.
 */
describe('site search ARIA posture', () => {
  const appHtml = readFileSync(resolve(__dirname, '../app.html'), 'utf8');

  it('does not claim an incomplete combobox/listbox widget on header search', () => {
    expect(appHtml).not.toContain('role="combobox"');
    expect(appHtml).not.toContain('role="listbox"');
    expect(appHtml).not.toContain('role="option"');
    expect(appHtml).toContain('aria-live="polite"');
  });
});
