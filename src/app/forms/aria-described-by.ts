/** Associate an invalid control with its visible error message id (WCAG 1.3.1 / 3.3.1). */
export function ariaDescribedByWhen(errorId: string, hasVisibleError: boolean): string | null {
  return hasVisibleError ? errorId : null;
}
