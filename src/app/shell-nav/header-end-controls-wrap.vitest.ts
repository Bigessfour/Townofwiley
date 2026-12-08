import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('header end controls wrapping', () => {
  it('allows the desktop end-control cluster to wrap between lg and xl', () => {
    const html = readFileSync(resolve(__dirname, '../app.html'), 'utf8');
    const scss = readFileSync(resolve(__dirname, '../app.scss'), 'utf8');

    expect(html).toMatch(/header-end-controls[^"]*flex-wrap/);
    expect(html).not.toMatch(/header-end-controls[^"]*flex-nowrap/);
    expect(scss).toMatch(/\.header-end-controls\s*\{[^}]*flex-wrap:\s*wrap/s);
  });
});
