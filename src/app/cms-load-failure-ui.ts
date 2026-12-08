export interface CmsCoreLoadFailureUi {
  loadState: 'studio' | 'error';
  contentSource: 'cached' | 'bundled';
  loadError: string | null;
}

/**
 * Public CMS core fetch failed. Prefer a quiet cached recovery over a failure banner.
 */
export function resolveCmsCoreLoadFailureUi(input: {
  usedCachedSnapshot: boolean;
  hardErrorMessage: string;
}): CmsCoreLoadFailureUi {
  if (input.usedCachedSnapshot) {
    return {
      loadState: 'studio',
      contentSource: 'cached',
      // Staff-visible degraded signal; public banner stays off via hasLoadFailed=false.
      loadError: 'Showing saved website copy while live content refresh reconnects.',
    };
  }

  return {
    loadState: 'error',
    contentSource: 'bundled',
    loadError: input.hardErrorMessage,
  };
}

/** Public shell banner: only when the store reports a hard load failure. */
export function shouldShowPublicCmsLoadBanner(input: {
  hasLoadFailed: boolean;
  loadError: string | null;
}): boolean {
  return input.hasLoadFailed;
}
