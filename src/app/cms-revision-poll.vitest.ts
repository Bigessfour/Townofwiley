import { describe, expect, it } from 'vitest';
import { shouldRunCmsRevisionPollTick } from './cms-revision-poll';

describe('shouldRunCmsRevisionPollTick', () => {
  it('polls only while the tab is visible', () => {
    expect(shouldRunCmsRevisionPollTick('visible')).toBe(true);
    expect(shouldRunCmsRevisionPollTick('hidden')).toBe(false);
    expect(shouldRunCmsRevisionPollTick('prerender')).toBe(false);
  });
});
