import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const panelScss = readFileSync(resolve(__dirname, './weather-panel.scss'), 'utf8');
const styles = readFileSync(resolve(__dirname, '../../styles.scss'), 'utf8');

describe('weather current card dark-mode contrast', () => {
  it('pins featured forecast type to --hero-text (always white), not --surface-inverse', () => {
    const currentCardBlock = panelScss.match(/\.weather-current-card\s*\{([\s\S]*?)\n\}/);
    expect(currentCardBlock?.[1]).toMatch(/color:\s*var\(--hero-text\)/);
    expect(currentCardBlock?.[1]).not.toMatch(/--surface-inverse/);
    expect(panelScss).toMatch(
      /\.weather-current-card[\s\S]{0,800}color:\s*var\(--hero-text\)/,
    );
  });

  it('keeps hero-card fills on forest tokens that do not flip with p-surface-0', () => {
    expect(styles).toMatch(/--hero-card-start:\s*var\(--wiley-forest-800\)/);
    expect(styles).toMatch(/--hero-card-end:\s*var\(--wiley-forest-950\)/);
    expect(styles).not.toMatch(
      /--hero-card-start:\s*color-mix\([^)]*--p-surface-0/,
    );
  });
});
