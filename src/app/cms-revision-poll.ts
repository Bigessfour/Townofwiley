/** Pause CDN revision polling while the tab is hidden to avoid wasted snapshot fetches. */
export function shouldRunCmsRevisionPollTick(
  visibilityState: DocumentVisibilityState | string,
): boolean {
  return visibilityState === 'visible';
}
