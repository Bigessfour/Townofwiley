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

  it('strips nested disallowed markup after unwrapping a banned parent', () => {
    const cleaned = sanitizeNoticeHtml(
      '<div><img src=x onerror="alert(1)"><p>ok</p><a href="//evil.example">bad</a></div>',
    );
    expect(cleaned).toContain('<p>ok</p>');
    expect(cleaned).not.toContain('onerror');
    expect(cleaned).not.toContain('<img');
    expect(cleaned).not.toContain('//evil.example');
  });
});
