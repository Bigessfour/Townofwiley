import type { NavigationExtras } from '@angular/router';
import { WEATHER_ALERT_SIGNUP_FRAGMENT } from '../app-copy/weather-alert-signup-fragment';

export interface ServicesFragmentNavigation {
  commands: string[];
  extras: NavigationExtras;
}

/**
 * Maps `/services#…` fragments that leave the services page to a router navigation.
 * `issue-report` stays on-page (handled by the component).
 */
export function resolveServicesFragmentNavigation(
  fragment: string | null | undefined,
): ServicesFragmentNavigation | null {
  if (fragment === 'payment-help') {
    return { commands: ['/pay-bill'], extras: { replaceUrl: true } };
  }

  if (fragment === 'weather-alerts') {
    return {
      commands: ['/weather'],
      extras: { replaceUrl: true, fragment: WEATHER_ALERT_SIGNUP_FRAGMENT },
    };
  }

  return null;
}
