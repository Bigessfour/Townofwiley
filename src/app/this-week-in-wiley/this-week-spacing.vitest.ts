import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const scss = readFileSync(resolve(__dirname, './this-week-in-wiley.component.scss'), 'utf8');

describe('this-week spacing tokens', () => {
  it('uses the canonical --space-xs..2xl scale (not numeric --space-3/4/5)', () => {
    expect(scss).not.toMatch(/--space-[0-9]/);
    expect(scss).toMatch(/--space-sm/);
    expect(scss).toMatch(/--space-md/);
  });
});
