import { describe, expect, it } from 'vitest';
import { buildSiteSearchComboboxAttrs } from './site-search-combobox';

describe('buildSiteSearchComboboxAttrs', () => {
  it('exposes combobox + listbox wiring when results are open', () => {
    expect(
      buildSiteSearchComboboxAttrs({
        listboxId: 'mega-site-search-listbox',
        expanded: true,
      }),
    ).toEqual({
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox',
      'aria-expanded': 'true',
      'aria-controls': 'mega-site-search-listbox',
    });
  });

  it('collapses aria-expanded when the list is closed', () => {
    expect(
      buildSiteSearchComboboxAttrs({
        listboxId: 'mobile-site-search-listbox',
        expanded: false,
      })['aria-expanded'],
    ).toBe('false');
  });
});
