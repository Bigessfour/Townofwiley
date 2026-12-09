import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffAuthService } from './auth/staff-auth.service';

const getUrl = vi.fn();

vi.mock('@aws-amplify/storage', () => ({
  getUrl: (...args: unknown[]) => getUrl(...args),
  list: vi.fn(),
  remove: vi.fn(),
  uploadData: vi.fn(),
}));

vi.mock('./admin-runtime-config', () => ({
  ensureAdminRuntimeConfigLoaded: vi.fn(async () => undefined),
  readAdminRuntimeConfig: vi.fn(() => ({})),
}));

import { DocumentUploadService } from './document-upload.service';

describe('DocumentUploadService.resolveDocumentHref', () => {
  beforeEach(() => {
    getUrl.mockReset();
    vi.stubGlobal('fetch', vi.fn());
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        DocumentUploadService,
        {
          provide: StaffAuthService,
          useValue: { isStaff: () => false, getAccessToken: async () => null },
        },
      ],
    });
  });

  it('prefers same-origin CloudFront /documents/ when the probe succeeds', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('%PDF', {
        status: 206,
        headers: { 'content-type': 'application/pdf' },
      }),
    );

    const service = TestBed.inject(DocumentUploadService);
    const href = await service.resolveDocumentHref('storage:documents/meeting-documents/a.pdf');
    expect(href).toMatch(/\/documents\/meeting-documents\/a\.pdf$/);
    expect(getUrl).not.toHaveBeenCalled();
  });

  it('treats HTML SPA fallback as missing and falls back to Cognito-signed URL', async () => {
    getUrl.mockResolvedValue({
      url: new URL('https://docs.example/documents/meeting-documents/a.pdf?X-Amz-Signature=1'),
    });
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      )
      .mockResolvedValueOnce(
        new Response('%PDF', { status: 206, headers: { 'content-type': 'application/pdf' } }),
      );

    const service = TestBed.inject(DocumentUploadService);
    const href = await service.resolveDocumentHref('storage:documents/meeting-documents/a.pdf');
    expect(href).toContain('X-Amz-Signature=1');
    expect(getUrl).toHaveBeenCalled();
  });

  it('does not treat gateway 504 on Cognito path as missing', async () => {
    // Same-origin missing (403), then Cognito 504 → still return signed URL
    getUrl.mockResolvedValue({
      url: new URL('https://docs.example/documents/meeting-documents/a.pdf?X-Amz-Signature=1'),
    });
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response('', { status: 403 }))
      .mockResolvedValueOnce(new Response('', { status: 504 }));

    const service = TestBed.inject(DocumentUploadService);
    const href = await service.resolveDocumentHref('storage:documents/meeting-documents/a.pdf');
    expect(href).toContain('X-Amz-Signature=1');
  });

  it('tries the legacy public/ candidate after a real 403 on the primary Cognito key', async () => {
    getUrl
      .mockResolvedValueOnce({
        url: new URL('https://docs.example/documents/meeting-documents/a.pdf?sig=primary'),
      })
      .mockResolvedValueOnce({
        url: new URL('https://docs.example/public/documents/meeting-documents/a.pdf?sig=legacy'),
      });
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response('', { status: 403 })) // same-origin
      .mockResolvedValueOnce(new Response('', { status: 403 })) // cognito primary
      .mockResolvedValueOnce(
        new Response('%PDF', { status: 206, headers: { 'content-type': 'application/pdf' } }),
      );

    const service = TestBed.inject(DocumentUploadService);
    const href = await service.resolveDocumentHref('storage:documents/meeting-documents/a.pdf');
    expect(href).toContain('sig=legacy');
  });
});
