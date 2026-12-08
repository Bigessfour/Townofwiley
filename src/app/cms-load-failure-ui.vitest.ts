import { describe, expect, it } from 'vitest';
import {
  resolveCmsCoreLoadFailureUi,
  shouldShowPublicCmsLoadBanner,
} from './cms-load-failure-ui';

describe('resolveCmsCoreLoadFailureUi', () => {
  it('treats a successful cached fallback as healthy (no public failure banner)', () => {
    expect(
      resolveCmsCoreLoadFailureUi({
        usedCachedSnapshot: true,
        hardErrorMessage: 'Network failed',
      }),
    ).toEqual({
      loadState: 'studio',
      contentSource: 'cached',
      loadError: null,
    });
  });

  it('surfaces a hard error when no cache is available', () => {
    expect(
      resolveCmsCoreLoadFailureUi({
        usedCachedSnapshot: false,
        hardErrorMessage: 'Network failed',
      }),
    ).toEqual({
      loadState: 'error',
      contentSource: 'bundled',
      loadError: 'Network failed',
    });
  });
});

describe('shouldShowPublicCmsLoadBanner', () => {
  it('shows the banner only for hard load failures', () => {
    expect(shouldShowPublicCmsLoadBanner({ hasLoadFailed: true, loadError: 'boom' })).toBe(true);
    expect(
      shouldShowPublicCmsLoadBanner({
        hasLoadFailed: false,
        loadError: 'Serving cached town content while reconnecting.',
      }),
    ).toBe(false);
    expect(shouldShowPublicCmsLoadBanner({ hasLoadFailed: false, loadError: null })).toBe(false);
  });
});
