import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const appHtml = readFileSync(resolve(__dirname, '../app.html'), 'utf8');

describe('desktop primary navigation landmark', () => {
  it('wraps the desktop megamenu in a labeled <nav>', () => {
    const navBlock = appHtml.match(
      /<nav\b[^>]*\[attr\.aria-label\]="appCopy\(\)\.primaryNavAriaLabel"[\s\S]*?data-testid="homepage-section-nav"[\s\S]*?<\/nav>/,
    );
    expect(navBlock, 'desktop megamenu must sit inside <nav [attr.aria-label]="…primaryNavAriaLabel">').not.toBeNull();
  });
});
