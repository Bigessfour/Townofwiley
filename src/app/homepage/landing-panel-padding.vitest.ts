import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, './homepage-landing.component.html'), 'utf8');
const scss = readFileSync(resolve(__dirname, './homepage-landing.component.scss'), 'utf8');

describe('landing panel padding', () => {
  it('keeps panel padding in SCSS tokens only (no Tailwind p-* on panel shells)', () => {
    expect(html).not.toMatch(/landing-shortcuts[^>]*\bp-\d/);
    expect(html).not.toMatch(/search-panel[^>]*\bp-\d/);
    expect(html).not.toMatch(/landing-weather-section[^>]*\bp-\d/);
    expect(scss).toMatch(/\.landing-shortcuts\.panel[\s\S]*padding:\s*var\(--panel-padding/);
  });
});
