/**
 * Same-origin public URLs for CMS PDFs via CloudFront `/documents/*`
 * (documents S3 bucket origin). Prefer these over Cognito-signed S3 hosts.
 */

/** Strip leading slashes and optional `storage:` prefix. */
export function normalizeCmsStorageKey(hrefOrKey: string): string {
  const trimmed = hrefOrKey.trim();
  const withoutScheme = trimmed.startsWith('storage:') ? trimmed.slice('storage:'.length) : trimmed;
  return withoutScheme.replace(/^\/+/, '');
}

/**
 * Map a storage key to a same-origin CloudFront path.
 * - `documents/meeting-documents/a.pdf` → `/documents/meeting-documents/a.pdf`
 * - `public/documents/newsletter/a.pdf` → `/documents/newsletter/a.pdf` (legacy Amplify public/ prefix)
 */
export function cmsStorageKeyToPublicPath(hrefOrKey: string): string | null {
  let key = normalizeCmsStorageKey(hrefOrKey);
  if (!key) {
    return null;
  }
  if (key.startsWith('public/documents/')) {
    key = key.slice('public/'.length);
  }
  if (!key.startsWith('documents/')) {
    return null;
  }
  return `/${key}`;
}

export function cmsStorageKeyToPublicUrl(
  hrefOrKey: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : 'https://townofwiley.gov',
): string | null {
  const path = cmsStorageKeyToPublicPath(hrefOrKey);
  if (!path) {
    return null;
  }
  const base = origin.replace(/\/$/, '');
  return `${base}${path}`;
}
