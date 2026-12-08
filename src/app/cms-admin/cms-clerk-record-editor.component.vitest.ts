/**
 * Symbol + contract smoke for clerk record editor.
 * Docs: docs/CLERK-CMS-GUIDE.md (Edit content → on-page form → See on website)
 * E2E completeness: e2e/specs/smoke/admin.cms.spec.ts (opens editor for post-notice)
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CmsClerkRecordEditorComponent } from './cms-clerk-record-editor.component';

const editorDir = dirname(fileURLToPath(import.meta.url));

describe('CmsClerkRecordEditorComponent', () => {
  it('exports the clerk record editor surface', () => {
    expect(CmsClerkRecordEditorComponent.name).toBe('CmsClerkRecordEditorComponent');
  });

  it('keeps post-save See on live website as a real target=_blank anchor', () => {
    const template = readFileSync(join(editorDir, 'cms-clerk-record-editor.component.html'), 'utf8');
    expect(template).toContain('data-testid="cms-verify-live-site"');
    expect(template).toContain('[href]="href"');
    expect(template).toContain('target="_blank"');
    expect(template).toContain('primeLiveSiteCache()');
    expect(template).not.toContain('window.open');
    expect(template).not.toContain('verifyOnLiveSite()');
  });
});
