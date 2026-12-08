import { describe, expect, it } from 'vitest';
import { WEATHER_ALERT_SIGNUP_FRAGMENT } from '../app-copy/weather-alert-signup-fragment';
import { resolveServicesFragmentNavigation } from './resolve-services-fragment-navigation';

describe('resolveServicesFragmentNavigation', () => {
  it('sends weather-alerts deep links to /weather#weather-alert-signup', () => {
    expect(resolveServicesFragmentNavigation('weather-alerts')).toEqual({
      commands: ['/weather'],
      extras: { replaceUrl: true, fragment: WEATHER_ALERT_SIGNUP_FRAGMENT },
    });
  });

  it('sends payment-help to /pay-bill without a fragment', () => {
    expect(resolveServicesFragmentNavigation('payment-help')).toEqual({
      commands: ['/pay-bill'],
      extras: { replaceUrl: true },
    });
  });

  it('returns null for issue-report and unknown fragments', () => {
    expect(resolveServicesFragmentNavigation('issue-report')).toBeNull();
    expect(resolveServicesFragmentNavigation(null)).toBeNull();
  });
});
