export interface SiteSearchComboboxAttrs {
  role: 'combobox';
  'aria-autocomplete': 'list';
  'aria-haspopup': 'listbox';
  'aria-expanded': 'true' | 'false';
  'aria-controls': string;
}

/** ARIA wiring for the typeahead site search input (WCAG 4.1.2). */
export function buildSiteSearchComboboxAttrs(input: {
  listboxId: string;
  expanded: boolean;
}): SiteSearchComboboxAttrs {
  return {
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-haspopup': 'listbox',
    'aria-expanded': input.expanded ? 'true' : 'false',
    'aria-controls': input.listboxId,
  };
}
