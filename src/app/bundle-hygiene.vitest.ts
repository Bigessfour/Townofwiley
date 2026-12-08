import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');

describe('frontend bundle hygiene', () => {
  it('loads primeicons only once (angular.json, not also styles.scss)', () => {
    const styles = readFileSync(resolve(root, 'styles.scss'), 'utf8');
    const angular = readFileSync(resolve(root, '../angular.json'), 'utf8');

    expect(angular).toMatch(/primeicons\/primeicons\.css/);
    expect(styles).not.toMatch(/@import ['"]primeicons\/primeicons\.css['"]/);
  });

  it('uses latin fontsource CSS entries to avoid shipping unused unicode ranges', () => {
    const styles = readFileSync(resolve(root, 'styles.scss'), 'utf8');
    expect(styles).toMatch(/@fontsource\/fraunces\/latin-600\.css/);
    expect(styles).toMatch(/@fontsource\/fraunces\/latin-700\.css/);
    expect(styles).toMatch(/@fontsource\/source-sans-3\/latin-400\.css/);
    expect(styles).toMatch(/@fontsource\/source-sans-3\/latin-600\.css/);
    expect(styles).not.toMatch(/@fontsource\/fraunces\/600\.css/);
    expect(styles).not.toMatch(/@fontsource\/source-sans-3\/400\.css/);
  });

  it('defers animation package load via provideAnimationsAsync', () => {
    const config = readFileSync(resolve(root, 'app/app.config.ts'), 'utf8');
    expect(config).toMatch(/provideAnimationsAsync/);
    expect(config).not.toMatch(/provideAnimations\(\)/);
  });

  it('keeps the production initial-bundle warning under 1.5mb', () => {
    const angular = JSON.parse(readFileSync(resolve(root, '../angular.json'), 'utf8')) as {
      projects: {
        'townofwiley-app': {
          architect: {
            build: {
              configurations: {
                production: {
                  budgets: { type: string; maximumWarning: string; maximumError: string }[];
                };
              };
            };
          };
        };
      };
    };

    const initial = angular.projects['townofwiley-app'].architect.build.configurations.production.budgets.find(
      (budget) => budget.type === 'initial',
    );
    expect(initial?.maximumWarning.toLowerCase()).toBe('1.5mb');
  });
});
