import { describe, expect, it } from 'vitest';
import {
  cmsStorageKeyToPublicPath,
  cmsStorageKeyToPublicUrl,
  normalizeCmsStorageKey,
} from './cms-document-public-url';

describe('cms-document-public-url', () => {
  it('normalizes storage keys', () => {
    expect(normalizeCmsStorageKey('storage:documents/a.pdf')).toBe('documents/a.pdf');
    expect(normalizeCmsStorageKey('/documents/a.pdf')).toBe('documents/a.pdf');
  });

  it('maps documents keys to same-origin paths', () => {
    expect(cmsStorageKeyToPublicPath('documents/meeting-documents/a.pdf')).toBe(
      '/documents/meeting-documents/a.pdf',
    );
    expect(cmsStorageKeyToPublicPath('storage:documents/newsletter/b.pdf')).toBe(
      '/documents/newsletter/b.pdf',
    );
    expect(cmsStorageKeyToPublicPath('public/documents/newsletter/b.pdf')).toBe(
      '/documents/newsletter/b.pdf',
    );
  });

  it('rejects non-document keys', () => {
    expect(cmsStorageKeyToPublicPath('media/cms/hero/x.webp')).toBeNull();
  });

  it('builds absolute public URLs', () => {
    expect(cmsStorageKeyToPublicUrl('documents/newsletter/a.pdf', 'https://townofwiley.gov')).toBe(
      'https://townofwiley.gov/documents/newsletter/a.pdf',
    );
  });
});
