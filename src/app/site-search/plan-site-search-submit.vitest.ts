import { describe, expect, it } from 'vitest';
import { planSiteSearchSubmit } from './plan-site-search-submit';

describe('planSiteSearchSubmit', () => {
  it('asks for homepage search help when the query is blank', () => {
    expect(planSiteSearchSubmit({ query: '  ', firstResultHref: null })).toEqual({
      kind: 'help',
    });
  });

  it('signals empty-results feedback when there are no hits', () => {
    expect(planSiteSearchSubmit({ query: 'xyzzy-no-match', firstResultHref: null })).toEqual({
      kind: 'empty-results',
      query: 'xyzzy-no-match',
    });
  });

  it('navigates to the first hit when results exist', () => {
    expect(
      planSiteSearchSubmit({ query: 'clerk', firstResultHref: '/contact#leadership' }),
    ).toEqual({
      kind: 'navigate',
      href: '/contact#leadership',
    });
  });
});
