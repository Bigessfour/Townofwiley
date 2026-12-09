/**
 * Sanitize clerk-authored notice HTML before public bind.
 * Allowlist only — no scripts, styles, or event handlers.
 */

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'UL',
  'OL',
  'LI',
  'A',
  'SPAN',
]);

function isSafeHref(href: string): boolean {
  const trimmed = href.trim().toLowerCase();
  // Protocol-relative URLs (`//evil.example`) must not pass the path-absolute check.
  if (trimmed.startsWith('//')) {
    return false;
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('/')
  );
}

function unwrapElement(el: HTMLElement): Node[] {
  const parent = el.parentNode;
  const inserted: Node[] = [];
  if (!parent) {
    return inserted;
  }
  while (el.firstChild) {
    const child = el.firstChild;
    parent.insertBefore(child, el);
    inserted.push(child);
  }
  parent.removeChild(el);
  return inserted;
}

/** Returns true when the string looks like HTML rather than plain text. */
export function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

/**
 * Strip disallowed tags/attrs. Plain text (no tags) is returned escaped by the template —
 * callers should use `innerHTML` only when this returns HTML (or always escape via text bind
 * for plain strings).
 */
export function sanitizeNoticeHtml(raw: string): string {
  const input = raw.trim();
  if (!input) {
    return '';
  }
  if (typeof DOMParser === 'undefined') {
    return input.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const doc = new DOMParser().parseFromString(`<div id="root">${input}</div>`, 'text/html');
  const root = doc.getElementById('root');
  if (!root) {
    return '';
  }

  const walk = (node: Node): void => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (!ALLOWED_TAGS.has(el.tagName)) {
        // Unwrap then walk relocated children — a prior snapshot of childNodes would skip them.
        for (const child of unwrapElement(el)) {
          walk(child);
        }
        return;
      }
      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        if (el.tagName === 'A' && name === 'href' && isSafeHref(attr.value)) {
          el.setAttribute('rel', 'noopener noreferrer');
          continue;
        }
        el.removeAttribute(attr.name);
      }
      if (el.tagName === 'A' && !el.getAttribute('href')) {
        for (const child of unwrapElement(el)) {
          walk(child);
        }
        return;
      }
    }
    for (const child of [...node.childNodes]) {
      walk(child);
    }
  };

  // Sanitize children only — never treat the wrapper div as content.
  for (const child of [...root.childNodes]) {
    walk(child);
  }
  return root.innerHTML;
}
