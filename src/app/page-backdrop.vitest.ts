import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(resolve(__dirname, '../styles.scss'), 'utf8');
const appScss = readFileSync(resolve(__dirname, './app.scss'), 'utf8');

describe('page backdrop stacking', () => {
  it('keeps a single linear page backdrop on body (no stacked radial glows)', () => {
    const bodyBlock = styles.match(/body\s*\{([\s\S]*?)\n\}/);
    expect(bodyBlock?.[1]).toBeTruthy();
    expect(bodyBlock![1]).toMatch(/linear-gradient/);
    expect(bodyBlock![1]).not.toMatch(/radial-gradient/);
  });

  it('does not restack glow gradients on the App host', () => {
    const hostBlock = appScss.match(/:host\s*\{([\s\S]*?)\n\}/);
    expect(hostBlock?.[1]).toBeTruthy();
    expect(hostBlock![1]).not.toMatch(/radial-gradient/);
    expect(hostBlock![1]).toMatch(/background:\s*transparent/);
  });

  it('drops glass blur from the hero landing card', () => {
    expect(appScss).not.toMatch(/\.hero-landing-copy[\s\S]{0,400}backdrop-filter/);
  });
});
