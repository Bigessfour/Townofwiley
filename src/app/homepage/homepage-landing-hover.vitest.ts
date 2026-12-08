import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const scssPath = resolve(__dirname, 'homepage-landing.component.scss');
const scss = readFileSync(scssPath, 'utf8');

/** Collect selectors that apply transform: var(--lift-hover) on :hover. */
function hoverLiftSelectors(source: string): string[] {
  const selectors: string[] = [];
  const blockPattern =
    /([^{}]+)\{\s*[^}]*transform:\s*var\(--lift-hover\)[^}]*\}/g;
  for (const match of source.matchAll(blockPattern)) {
    const selectorList = match[1]
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (const selector of selectorList) {
      if (selector.includes(':hover')) {
        selectors.push(selector);
      }
    }
  }
  return selectors;
}

describe('homepage landing hover affordance', () => {
  it('does not lift non-interactive section wrappers on hover', () => {
    const hoverLifts = hoverLiftSelectors(scss);
    const forbidden = ['.landing-shortcuts:hover', '.support-strip:hover', '.panel:hover'];

    for (const selector of forbidden) {
      expect(hoverLifts, `${selector} should not lift`).not.toContain(selector);
    }
  });

  it('still lifts interactive cards on hover', () => {
    const hoverLifts = hoverLiftSelectors(scss);
    expect(hoverLifts).toEqual(
      expect.arrayContaining([
        '.task-card:hover',
        '.feature-card:hover',
        '.notice-card:hover',
      ]),
    );
  });
});
