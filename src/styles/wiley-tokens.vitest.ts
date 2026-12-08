import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const tokensPath = resolve(__dirname, '_wiley-tokens.scss');
const tokensSource = readFileSync(tokensPath, 'utf8');

function readCssCustomProperty(source: string, propertyName: string): string {
  const pattern = new RegExp(`${propertyName}\\s*:\\s*([^;]+);`, 'm');
  const match = source.match(pattern);
  if (!match?.[1]) {
    throw new Error(`Missing CSS custom property ${propertyName} in ${tokensPath}`);
  }
  return match[1].replace(/\s+/g, ' ').trim();
}

describe('Wiley design tokens', () => {
  it('lists Source Sans 3 first in --font-body so the bundled face is actually used', () => {
    const fontBody = readCssCustomProperty(tokensSource, '--font-body');
    expect(fontBody.startsWith("'Source Sans 3'")).toBe(true);
  });

  it('keeps dark-mode primary/link on forest-gold (not cyan)', () => {
    const darkBlock = tokensSource.match(/html\.wiley-dark\s*\{([\s\S]*?)\n\}/);
    expect(darkBlock?.[1]).toBeTruthy();
    const dark = darkBlock![1];
    expect(dark).not.toMatch(/--wiley-color-primary:\s*#2ab5d7/);
    expect(dark).not.toMatch(/--wiley-color-link:\s*#2ab5d7/);
    expect(dark).toMatch(/--wiley-color-primary:\s*#edb657/);
    expect(dark).toMatch(/--wiley-color-link:\s*#f3d08a/);
  });
});
