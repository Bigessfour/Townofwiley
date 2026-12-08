import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ariaDescribedByWhen } from './aria-described-by';

describe('ariaDescribedByWhen', () => {
  it('returns the error id only when the field is invalid and showing a message', () => {
    expect(ariaDescribedByWhen('a11y-contact-error', true)).toBe('a11y-contact-error');
    expect(ariaDescribedByWhen('a11y-contact-error', false)).toBeNull();
  });

  it('is wired on the accessibility barrier form controls', () => {
    const html = readFileSync(
      resolve(__dirname, '../accessibility-support/accessibility-support.html'),
      'utf8',
    );
    expect(html).toContain('aria-describedby');
    expect(html).toContain('a11y-contact-error');
    expect(html).toContain('a11y-page-error');
    expect(html).toContain('a11y-details-error');
  });
});
