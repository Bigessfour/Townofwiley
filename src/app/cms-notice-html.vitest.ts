import { describe, expect, it } from 'vitest';
import { looksLikeHtml, sanitizeNoticeHtml } from './cms-notice-html';

describe('cms-notice-html', () => {
  it('detects html-ish strings', () => {
    expect(looksLikeHtml('<p>Hi</p>')).toBe(true);
    expect(looksLikeHtml('Plain line')).toBe(false);
  });

  it('keeps allowlisted markup and strips scripts', () => {
    const cleaned = sanitizeNoticeHtml(
      '<p>Hello <strong>town</strong></p><script>alert(1)</script><a href="https://townofwiley.gov">Site</a>',
    );
    expect(cleaned).toContain('<strong>town</strong>');
    expect(cleaned).not.toContain('script');
    expect(cleaned).toContain('href="https://townofwiley.gov"');
  });

  it('drops javascript hrefs', () => {
    const cleaned = sanitizeNoticeHtml('<a href="javascript:alert(1)">x</a>');
    expect(cleaned).not.toContain('javascript:');
  });
});
