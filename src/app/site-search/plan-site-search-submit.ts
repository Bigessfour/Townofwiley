export type SiteSearchSubmitPlan =
  | { kind: 'help' }
  | { kind: 'empty-results'; query: string }
  | { kind: 'navigate'; href: string };

/** Decide what Enter/submit on site search should do. */
export function planSiteSearchSubmit(input: {
  query: string;
  firstResultHref: string | null | undefined;
}): SiteSearchSubmitPlan {
  const query = input.query.trim();

  if (!query) {
    return { kind: 'help' };
  }

  if (!input.firstResultHref) {
    return { kind: 'empty-results', query };
  }

  return { kind: 'navigate', href: input.firstResultHref };
}
