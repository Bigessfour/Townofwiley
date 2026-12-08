import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { looksLikeHtml, sanitizeNoticeHtml } from './cms-notice-html';

/**
 * When `detail` contains HTML, returns sanitized SafeHtml for `[innerHTML]`.
 * Otherwise returns null so the template can fall back to text binding.
 */
@Pipe({ name: 'cmsNoticeHtml', standalone: true })
export class CmsNoticeHtmlPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(detail: string | null | undefined): SafeHtml | null {
    if (!detail || !looksLikeHtml(detail)) {
      return null;
    }
    return this.sanitizer.bypassSecurityTrustHtml(sanitizeNoticeHtml(detail));
  }
}
