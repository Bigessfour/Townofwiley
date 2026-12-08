import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const routesSource = readFileSync(resolve(__dirname, '../app.routes.ts'), 'utf8');

describe('legacy /records redirect', () => {
  it('sends /records to /meetings to match Meetings & documents nav', () => {
    expect(routesSource).toMatch(
      /path:\s*'records'[\s\S]*?redirectTo:\s*'\/meetings'/,
    );
  });
});
