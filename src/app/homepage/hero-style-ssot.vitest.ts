import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('homepage hero style ownership', () => {
  it('keeps hero-landing layout rules out of global styles.scss (app.scss is SSOT)', () => {
    const styles = readFileSync(resolve(__dirname, '../../styles.scss'), 'utf8');
    expect(styles).not.toMatch(/^\.hero-landing\s*\{/m);
    expect(styles).not.toMatch(/^\.hero-landing-media\s*\{/m);
    expect(styles).not.toMatch(/^\.hero-landing-inner\s*\{/m);
  });

  it('defines hero-landing in app.scss', () => {
    const appScss = readFileSync(resolve(__dirname, '../app.scss'), 'utf8');
    expect(appScss).toMatch(/\.hero-landing\b/);
  });
});
