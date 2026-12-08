import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  clearCmsCache,
  CMS_LIVE_REFRESH_TTL_MS,
  CMS_REVISION_POLL_MS,
  CMS_SNAPSHOT_STORAGE_KEY,
  LocalizedCmsContentStore,
} from './site-cms-content';

interface TestRuntimeConfig {
  cms?: {
    appSync?: {
      region?: string;
      apiEndpoint?: string;
      apiKey?: string;
    };
  };
}

describe('LocalizedCmsContentStore', () => {
  let httpTesting: HttpTestingController;
  const runtimeWindow = window as Window & {
    __TOW_RUNTIME_CONFIG__?: TestRuntimeConfig;
    __TOW_RUNTIME_CONFIG_OVERRIDE__?: TestRuntimeConfig;
  };
  const globalTestFlags = globalThis as { __TOW_CMS_SKIP_AUTO_INIT__?: boolean };

  beforeAll(() => {
    globalTestFlags.__TOW_CMS_SKIP_AUTO_INIT__ = true;
  });

  afterAll(() => {
    delete globalTestFlags.__TOW_CMS_SKIP_AUTO_INIT__;
  });

  async function waitForCmsInitialization(options?: {
    snapshotBody?: object | null;
    revision?: string | null;
  }): Promise<void> {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      if (!httpTesting) {
        return;
      }

      const snapshotBody = options?.snapshotBody;
      for (const request of httpTesting.match((req) => req.url.includes('/cms-snapshot.json'))) {
        if (snapshotBody) {
          request.flush(snapshotBody);
        } else {
          request.flush(null, { status: 404, statusText: 'Not Found' });
        }
      }

      const revision =
        options?.revision ??
        (snapshotBody && 'savedAt' in snapshotBody
          ? String((snapshotBody as { savedAt?: string }).savedAt ?? '')
          : null);
      for (const request of httpTesting.match((req) => req.url.includes('/cms-revision.json'))) {
        if (revision) {
          request.flush({ version: 1, revision, savedAt: revision });
        } else {
          request.flush(null, { status: 404, statusText: 'Not Found' });
        }
      }

      const pendingCdnRequests = httpTesting.match(
        (req) => req.url.includes('/cms-snapshot.json') || req.url.includes('/cms-revision.json'),
      );
      if (pendingCdnRequests.length === 0 && attempt >= 2) {
        break;
      }
    }
  }

  function hoursAgo(hours: number): string {
    return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  }

  async function injectFreshCmsStore(): Promise<LocalizedCmsContentStore> {
    const store = TestBed.inject(LocalizedCmsContentStore);
    store.resetForUnitTests();
    await Promise.resolve();
    return store;
  }

  async function settleCmsStore(store: LocalizedCmsContentStore): Promise<void> {
    await store.whenInitSettledForTests();
  }

  function flushBuildSnapshotRequests(
    body: unknown = null,
    status?: number,
    statusText?: string,
  ): void {
    const resolvedStatus = status ?? (body === null ? 404 : 200);
    const resolvedText = statusText ?? (body === null ? 'Not Found' : 'OK');

    for (const request of httpTesting.match((req) => req.url.includes('/cms-snapshot.json'))) {
      request.flush(body as object | null, { status: resolvedStatus, statusText: resolvedText });
    }

    if (body !== null && typeof body === 'object' && 'savedAt' in body) {
      const savedAt = String((body as { savedAt?: string }).savedAt ?? '');
      if (savedAt) {
        flushRevisionRequests({ version: 1, revision: savedAt, savedAt });
      }
    } else if (body === null) {
      flushRevisionRequests();
    }
  }

  function flushRevisionRequests(body: unknown = null, status?: number, statusText?: string): void {
    const resolvedStatus = status ?? (body === null ? 404 : 200);
    const resolvedText = statusText ?? (body === null ? 'Not Found' : 'OK');

    for (const request of httpTesting.match((req) => req.url.includes('/cms-revision.json'))) {
      request.flush(body as object | null, { status: resolvedStatus, statusText: resolvedText });
    }
  }

  /** Wait for a GraphQL POST whose query includes `part`, then flush it. */
  async function flushGraphqlContaining(part: string, response: object): Promise<void> {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      await Promise.resolve();
      const matches = httpTesting.match(
        (req) =>
          req.url === 'https://cms.example.com/graphql' &&
          typeof req.body?.query === 'string' &&
          req.body.query.includes(part),
      );
      if (matches.length > 0) {
        matches[0]?.flush(response);
        return;
      }
    }
    throw new Error(`Timed out waiting for GraphQL query containing ${part}`);
  }

  async function flushAnnouncementScheduleOptional(items: unknown[] = []): Promise<void> {
    await flushGraphqlContaining('ListAnnouncementSchedule', {
      data: { listAnnouncements: { items } },
    });
  }

  async function flushHomepageTasksOptional(items: unknown[] = []): Promise<void> {
    await flushGraphqlContaining('ListHomepageTasks', {
      data: { listHomepageTasks: { items } },
    });
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    window.localStorage.setItem('tow-site-language', 'en');
  });

  afterEach(() => {
    delete runtimeWindow.__TOW_RUNTIME_CONFIG__;
    delete runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__;
    window.localStorage.removeItem('tow-site-language');
    window.localStorage.removeItem(CMS_SNAPSHOT_STORAGE_KEY);
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('uses bundled fallback content when runtime config is missing', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests();
    await Promise.resolve();

    expect(store.isLoading()).toBe(false);
    expect(store.loadError()).toBeNull();
    expect(store.persistenceSummary()).toContain('runtime config is missing');
    expect(store.hero().title).toBe('Town of Wiley');
    expect(store.notices().length).toBeGreaterThan(0);
    expect(store.contacts()[0]?.id).toBe('town-information');

    httpTesting.verify();
  });

  it('keeps bundled official contacts when build snapshot records use unstable ids', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests({
      version: 1,
      savedAt: new Date().toISOString(),
      contactRecords: [
        {
          id: '94d5fe8f-6e50-429f-9bde-0993e0ead939',
          label: 'Town Clerk',
          value: 'Debbie Dillon',
          detail: 'Point of Contact for Official Town Business',
          href: null,
          linkLabel: null,
          displayOrder: 1,
        },
      ],
      alertBannerRecords: [],
      noticeRecords: [],
      eventRecords: [],
      businessRecords: [],
      publicDocumentRecords: [],
      externalNewsLinkRecords: [],
    });
    await waitForCmsInitialization();

    expect(store.contacts().find((contact) => contact.id === 'city-clerk')?.href).toBe(
      'mailto:clerk@townofwiley.gov',
    );
    expect(store.contacts().find((contact) => contact.id === 'town-information')?.href).toBe(
      'tel:+17198294974',
    );
    expect(store.contacts().find((contact) => contact.id === 'town-superintendent')?.href).toBe(
      'mailto:clerk@townofwiley.gov',
    );

    httpTesting.verify();
  });

  it('loads and normalizes public CMS content from AppSync', async () => {
    window.localStorage.setItem('tow-site-language', 'es');
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    await waitForCmsInitialization();

    const coreRequest = httpTesting.expectOne('https://cms.example.com/graphql');
    expect(coreRequest.request.method).toBe('POST');
    expect(coreRequest.request.headers.get('x-api-key')).toBe('test-public-api-key');
    expect(coreRequest.request.body.query as string).toContain('GetPublicCmsCoreContent');
    expect(coreRequest.request.body.query as string).toContain('listSiteSettings(limit: 1)');
    expect(coreRequest.request.body.query as string).toContain(
      'listAnnouncements(filter: { and: [{ active: { eq: true } }] }, limit: 50)',
    );
    expect(coreRequest.request.body.query as string).toContain('announcementKind');
    expect(coreRequest.request.body.query as string).toContain(
      'listEvents(filter: { and: [{ active: { eq: true } }] }, limit: 50)',
    );
    expect(coreRequest.request.body.query as string).not.toContain('listBusinesses');

    coreRequest.flush({
      data: {
        listSiteSettings: {
          items: [
            {
              townName: 'Town of Wiley',
              heroEyebrow: 'Town of Wiley, Colorado',
              heroStatus: 'Official Town Website',
              heroTitle: 'Town of Wiley',
              heroMessage: 'Town notices, meetings, weather, and services.',
              heroSubtext: 'Services, meetings, and Town Hall contacts for Wiley residents.',
              welcomeLabel: 'Welcome Photo',
              welcomeHeading: 'Welcome to the Town of Wiley online home',
              welcomeBody:
                'Use this homepage to reach the most important town information quickly.',
              welcomeCaption: 'Town of Wiley welcome image.',
              heroImageUrl: 'https://example.com/hero.webp',
            },
          ],
        },
        listAlertBanners: {
          items: [
            {
              id: 'enabled-default-banner',
              enabled: true,
              label: 'Town Alert',
              title: 'Urgent town update',
              detail:
                'Use this banner for emergency changes, closures, or critical public information.',
              linkLabel: 'Contact Town Hall',
              linkHref: 'tel:+17198294974',
              updatedAt: '2026-04-12T12:00:00Z',
            },
            {
              id: 'disabled-banner',
              enabled: false,
              label: 'Urgent town update',
              title: 'Disabled banner should not win',
              detail: 'This banner is not active.',
              linkLabel: 'Contact Town Hall',
              linkHref: 'tel:+17198294974',
              updatedAt: '2026-04-11T12:00:00Z',
            },
            {
              id: 'active-banner',
              enabled: true,
              label: 'Urgent town update',
              title: 'Main Street closed tonight',
              detail: 'Crews will close Main Street from 8 PM until midnight for utility repairs.',
              linkLabel: 'Contact Town Hall',
              linkHref: 'tel:+17198294974',
              updatedAt: '2026-04-10T12:00:00Z',
            },
          ],
        },
        listAnnouncements: {
          items: [
            {
              id: 'retired-launch',
              title: "Welcome to Wiley's New Website",
              date: '2026-03-30',
              detail:
                'We developed this website in house to better offer Wiley Residents quality services.',
              priority: 0,
              active: true,
            },
            {
              id: 'water-outage',
              title: 'Water outage on Main Street',
              date: '2026-04-18',
              detail: 'Crews will repair a broken main from 10 PM until approximately 2 AM.',
              priority: 2,
              active: true,
            },
            {
              id: 'inactive-announcement',
              title: 'Inactive announcement',
              date: '2026-04-06',
              detail: 'This should be filtered out.',
              priority: 1,
              active: false,
            },
          ],
        },
        listEvents: {
          items: [
            {
              id: 'inactive-event',
              title: 'Inactive event',
              description: 'This should be filtered out.',
              location: 'Town Hall',
              start: '2026-04-04T09:00:00-06:00',
              end: '2026-04-04T10:00:00-06:00',
              active: false,
            },
            {
              id: 'may-meeting',
              title: 'May Council Meeting',
              description: 'Regular monthly council meeting.',
              location: 'Town Hall',
              start: '2026-04-20T18:00:00-06:00',
              end: '2026-04-20T20:00:00-06:00',
              active: true,
            },
            {
              id: 'april-workshop',
              title: 'April Workshop',
              description: 'Budget workshop before the next meeting.',
              location: 'Town Hall',
              start: '2026-04-12T18:00:00-06:00',
              end: '2026-04-12T19:00:00-06:00',
              active: true,
            },
          ],
        },
        listOfficialContacts: {
          items: [
            {
              id: 'clerk-desk',
              label: 'City Clerk',
              value: 'Deb Dillon',
              detail: 'Clerk services and meeting packets.',
              href: 'mailto:clerk@townofwiley.gov',
              linkLabel: 'clerk@townofwiley.gov',
              displayOrder: 2,
            },
            {
              id: 'town-information',
              label: 'Town Information',
              value: '(719) 829-4974',
              detail: 'Wiley Town Hall, 304 Main Street.',
              href: 'tel:+17198294974',
              displayOrder: 1,
            },
          ],
        },
      },
    });

    await Promise.resolve();
    await flushAnnouncementScheduleOptional();

    const extendedMatches = await (async () => {
      for (let attempt = 0; attempt < 25; attempt += 1) {
        await Promise.resolve();
        const matches = httpTesting.match(
          (req) =>
            req.url === 'https://cms.example.com/graphql' &&
            typeof req.body?.query === 'string' &&
            req.body.query.includes('GetPublicCmsExtendedContent'),
        );
        if (matches.length > 0) {
          return matches;
        }
      }
      throw new Error('Timed out waiting for GetPublicCmsExtendedContent');
    })();
    const extendedRequest = extendedMatches[0]!;
    expect(extendedRequest.request.body.query as string).toContain(
      'listBusinesses(filter: { active: { eq: true } }, limit: 100)',
    );
    expect(extendedRequest.request.body.query as string).toContain(
      'listPublicDocuments(filter: { active: { eq: true } }, limit: 100)',
    );
    expect(extendedRequest.request.body.query as string).toContain(
      'listExternalNewsLinks(filter: { and: [{ active: { eq: true } }] }, limit: 50)',
    );
    expect(extendedRequest.request.body.query as string).toContain(
      'listLeadershipRosterEntries(filter: { and: [{ active: { eq: true } }] }, limit: 50)',
    );
    expect(extendedRequest.request.body.query as string).toContain(
      'listSiteCopies(filter: { active: { eq: true } }, limit: 200)',
    );

    extendedRequest.flush({
      data: {
        listBusinesses: {
          items: [
            {
              id: 'z-business',
              name: 'Z Business',
              phone: '719-000-0000',
              address: 'Z Street, Wiley, CO',
              website: 'https://example.com',
              description: 'Should be hidden because it is inactive.',
              imageUrl: 'https://example.com/z.webp',
              active: false,
              displayOrder: 1,
            },
            {
              id: 'a-business',
              name: 'A Business',
              phone: '719-111-1111',
              address: 'A Street, Wiley, CO',
              website: 'https://alpha.example.com',
              description: 'Alpha description',
              imageUrl: 'https://alpha.example.com/a.webp',
              active: true,
              displayOrder: 5,
            },
            {
              id: 'b-business',
              name: 'B Business',
              phone: '719-222-2222',
              address: 'B Street, Wiley, CO',
              website: 'https://beta.example.com',
              description: 'Beta description',
              imageUrl: 'https://beta.example.com/b.webp',
              active: true,
              displayOrder: 2,
            },
          ],
        },
        listPublicDocuments: {
          items: [
            {
              id: 'inactive-doc',
              title: 'Inactive doc',
              summary: 'Should be filtered out.',
              sectionId: 'records-requests',
              status: 'Draft',
              format: 'PDF',
              href: '/documents/inactive.pdf',
              downloadFileName: 'inactive.pdf',
              keywords: ['inactive'],
              active: false,
              displayOrder: 1,
            },
            {
              id: 'minutes-2026-04',
              title: 'Council Meeting Minutes',
              summary: 'Approved minutes for the April meeting.',
              sectionId: 'meeting-documents',
              status: 'Approved',
              format: 'PDF',
              href: '/documents/minutes-2026-04.pdf',
              downloadFileName: null,
              keywords: ['minutes', null, 'agenda'],
              active: true,
              displayOrder: 2,
            },
            {
              id: 'agenda-2026-04',
              title: 'Council Meeting Agenda Packet',
              titleEs: 'Paquete de agenda del concejo',
              summary: 'Agenda packet for the April meeting.',
              summaryEs: 'Paquete de agenda para la reunion de abril.',
              sectionId: 'meeting-documents',
              status: 'Published',
              statusEs: 'Publicado',
              format: 'PDF',
              href: '/documents/agenda-2026-04.pdf',
              downloadFileName: null,
              keywords: ['agenda', 'meeting'],
              active: true,
              displayOrder: 1,
            },
          ],
        },
        listExternalNewsLinks: {
          items: [
            {
              id: 'inactive-news',
              title: 'Inactive news',
              url: 'https://example.com/inactive',
              source: 'Example',
              active: false,
              displayOrder: 1,
            },
            {
              id: 'regional-news',
              title: 'Regional Coverage',
              url: 'https://example.com/regional',
              source: 'Regional Source',
              active: true,
              displayOrder: 3,
            },
            {
              id: 'local-news',
              title: 'Local Coverage',
              url: 'https://example.com/local',
              source: 'Local Source',
              active: true,
              displayOrder: 1,
            },
          ],
        },
        listLeadershipRosterEntries: {
          items: [
            {
              id: 'lr-1',
              groupId: 'mayor-council',
              displayOrder: 1,
              lineEn: 'Mayor: From CMS',
              lineEs: 'Alcalde: Desde CMS',
              active: true,
            },
          ],
        },
        listSiteCopies: { items: [] },
      },
    });

    await flushHomepageTasksOptional();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-14T12:00:00Z'));

    expect(store.isLoading()).toBe(false);
    expect(store.loadError()).toBeNull();
    expect(store.persistenceSummary()).toContain('Amplify Studio');
    expect(store.hero().title).toBe('Pueblo de Wiley');
    expect(store.hero().eyebrow).toBe('Pueblo de Wiley, Colorado');
    expect(store.alertBanner().enabled).toBe(true);
    expect(store.alertBanner().title).toBe('Main Street cerrada esta noche');
    expect(store.notices().map((notice) => notice.title)).toEqual(['Corte de agua en Main Street']);
    expect(store.notices()[0]?.date).toContain('abril');
    expect(store.events().map((event) => event.title)).toEqual(['May Council Meeting']);
    expect(store.contacts().map((contact) => contact.label)).toEqual([
      'Informacion del pueblo',
      'Secretaria municipal',
      'Superintendente del pueblo',
    ]);
    expect(store.businesses().map((business) => business.name)).toEqual([
      'B Business',
      'A Business',
    ]);
    expect(store.publicDocuments().map((document) => document.title)).toEqual([
      'Council Meeting Agenda Packet',
      'Council Meeting Minutes',
    ]);
    expect(store.publicDocuments()[0]?.downloadFileName).toBe('');
    expect(store.publicDocuments()[0]?.titleEs).toBe('Paquete de agenda del concejo');
    expect(store.publicDocuments()[0]?.summaryEs).toBe(
      'Paquete de agenda para la reunion de abril.',
    );
    expect(store.publicDocuments()[1]?.keywords).toEqual(['minutes', 'agenda']);
    expect(store.externalNewsLinks().map((link) => link.title)).toEqual([
      'Local Coverage',
      'Regional Coverage',
    ]);
    expect(store.leadershipRosterLinesByGroup().get('mayor-council')).toEqual([
      'Alcalde: Desde CMS',
    ]);

    httpTesting.verify();
  });

  it('does not activate an enabled CMS alert that only contains bundled fallback copy', async () => {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests();
    await waitForCmsInitialization();

    httpTesting.expectOne('https://cms.example.com/graphql').flush({
      data: {
        listSiteSettings: { items: [] },
        listAlertBanners: {
          items: [
            {
              id: 'enabled-default-banner',
              enabled: true,
              label: 'Town Alert',
              title: 'Urgent town update',
              detail:
                'Use this banner for emergency changes, closures, or critical public information.',
              linkLabel: 'Contact Town Hall',
              linkHref: 'tel:+17198294974',
              updatedAt: '2026-04-12T12:00:00Z',
            },
          ],
        },
        listAnnouncements: { items: [] },
        listEvents: { items: [] },
        listOfficialContacts: { items: [] },
      },
    });

    await Promise.resolve();
    await flushAnnouncementScheduleOptional();
    await flushGraphqlContaining('GetPublicCmsExtendedContent', {
      data: {
        listBusinesses: { items: [] },
        listPublicDocuments: { items: [] },
        listExternalNewsLinks: { items: [] },
        listLeadershipRosterEntries: { items: [] },
        listSiteCopies: { items: [] },
      },
    });
    await flushHomepageTasksOptional();

    expect(store.alertBanner().enabled).toBe(false);
    expect(store.alertBanner().title).toBe('Urgent town update');

    httpTesting.verify();
  });

  it('falls back with a friendly message when AppSync returns 504 after retries', async () => {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests();
    await waitForCmsInitialization();

    vi.useFakeTimers();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      httpTesting
        .expectOne('https://cms.example.com/graphql')
        .flush('Gateway Timeout', { status: 504, statusText: 'Gateway Timeout' });

      if (attempt < 2) {
        await vi.advanceTimersByTimeAsync(1_500 * (attempt + 1));
      }
    }

    await Promise.resolve();

    expect(store.hasLoadFailed()).toBe(true);
    expect(store.loadError()).toContain('timed out');
    expect(store.hero().title).toBe('Town of Wiley');

    httpTesting.verify();
  });

  it('serves cached browser snapshot without AppSync when CDN revision is unavailable', async () => {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    window.localStorage.setItem(
      CMS_SNAPSHOT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: hoursAgo(8),
        siteSettings: {
          townName: 'Town of Wiley',
          heroTitle: 'Cached Town of Wiley',
        },
        alertBannerRecords: [],
        noticeRecords: [
          {
            id: 'cached-notice',
            title: 'Cached water notice',
            date: '2026-06-18',
            detail: 'Cached detail',
            active: true,
          },
        ],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      }),
    );

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests();
    flushRevisionRequests();
    await waitForCmsInitialization();
    await settleCmsStore(store);

    expect(store.isUsingCachedSnapshot()).toBe(true);
    expect(store.hero().title).toBe('Cached Town of Wiley');
    expect(store.notices().length).toBeGreaterThan(0);

    httpTesting.verify();
  });

  it('clearCmsCache removes the persisted CMS snapshot key', () => {
    window.localStorage.setItem(CMS_SNAPSHOT_STORAGE_KEY, '{"version":1}');
    clearCmsCache();
    expect(window.localStorage.getItem(CMS_SNAPSHOT_STORAGE_KEY)).toBeNull();
  });

  it('skips AppSync when CDN revision matches the build snapshot', async () => {
    const revision = '2026-06-20T12:00:00.000Z';
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests({
      version: 1,
      savedAt: revision,
      siteSettings: { townName: 'Town of Wiley', heroTitle: 'CDN snapshot title' },
      alertBannerRecords: [],
      noticeRecords: [],
      eventRecords: [],
      contactRecords: [],
      businessRecords: [],
      publicDocumentRecords: [],
      externalNewsLinkRecords: [],
      leadershipRosterRecords: [],
    });
    flushRevisionRequests({ version: 1, revision, savedAt: revision });
    await waitForCmsInitialization();

    expect(store.hero().title).toBe('CDN snapshot title');
    expect(store.contentSource()).toBe('cached');
    expect(CMS_REVISION_POLL_MS).toBe(2 * 60 * 1000);

    httpTesting.verify();
  });

  it('reloads CDN snapshot without AppSync when revision changes', async () => {
    const oldRevision = '2026-06-20T11:00:00.000Z';
    const newRevision = '2026-06-20T12:30:00.000Z';
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    window.localStorage.setItem(
      CMS_SNAPSHOT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: oldRevision,
        siteSettings: { townName: 'Town of Wiley', heroTitle: 'Old browser copy' },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      }),
    );

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    await waitForCmsInitialization({
      revision: newRevision,
      snapshotBody: {
        version: 1,
        savedAt: newRevision,
        siteSettings: { townName: 'Town of Wiley', heroTitle: 'Updated CDN copy' },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      },
    });

    expect(store.hero().title).toBe('Updated CDN copy');
    expect(store.contentSource()).toBe('cached');

    httpTesting.verify();
  });

  it('skips AppSync when revision matches a fresh browser snapshot', async () => {
    const revision = hoursAgo(2);
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    window.localStorage.setItem(
      CMS_SNAPSHOT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: revision,
        siteSettings: {
          townName: 'Town of Wiley',
          heroTitle: 'Cached Town of Wiley',
        },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      }),
    );

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    flushBuildSnapshotRequests();
    flushRevisionRequests({ version: 1, revision, savedAt: revision });
    await waitForCmsInitialization();
    await settleCmsStore(store);

    expect(store.hero().title).toBe('Cached Town of Wiley');
    expect(CMS_LIVE_REFRESH_TTL_MS).toBe(6 * 60 * 60 * 1000);
    expect(store.contentSource()).toBe('cached');

    httpTesting.verify();
  });

  it('refreshContent reloads CDN snapshot when revision changes without AppSync', async () => {
    const initialRevision = '2026-06-20T12:00:00.000Z';
    const refreshedRevision = '2026-06-20T12:45:00.000Z';
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    await waitForCmsInitialization({
      revision: initialRevision,
      snapshotBody: {
        version: 1,
        savedAt: initialRevision,
        siteSettings: { townName: 'Town of Wiley', heroTitle: 'Initial CDN title' },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      },
    });

    const refreshPromise = store.refreshContent();
    await waitForCmsInitialization({
      revision: refreshedRevision,
      snapshotBody: {
        version: 1,
        savedAt: refreshedRevision,
        siteSettings: { townName: 'Town of Wiley', heroTitle: 'Refreshed CDN title' },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      },
    });
    await refreshPromise;

    expect(store.hero().title).toBe('Refreshed CDN title');
    httpTesting.verify();
  });

  it('forceLiveRefresh does not restore localStorage when live AppSync core load fails', async () => {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      cms: {
        appSync: {
          region: 'us-east-2',
          apiEndpoint: 'https://cms.example.com/graphql',
          apiKey: 'test-public-api-key',
        },
      },
    };

    window.localStorage.setItem(
      CMS_SNAPSHOT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: hoursAgo(8),
        siteSettings: {
          townName: 'Town of Wiley',
          heroTitle: 'Cached Town of Wiley',
        },
        alertBannerRecords: [],
        noticeRecords: [],
        eventRecords: [],
        contactRecords: [],
        businessRecords: [],
        publicDocumentRecords: [],
        externalNewsLinkRecords: [],
      }),
    );

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LocalizedCmsContentStore],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    const store = await injectFreshCmsStore();
    await waitForCmsInitialization();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-14T12:00:00Z'));

    expect(store.isUsingCachedSnapshot()).toBe(true);
    expect(store.hero().title).toBe('Cached Town of Wiley');

    const refreshPromise = store.forceLiveRefresh();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      httpTesting
        .expectOne('https://cms.example.com/graphql')
        .flush('Gateway Timeout', { status: 504, statusText: 'Gateway Timeout' });

      if (attempt < 2) {
        await vi.advanceTimersByTimeAsync(1_500 * (attempt + 1));
      }
    }
    await refreshPromise;

    expect(store.isUsingCachedSnapshot()).toBe(false);
    expect(store.hasLoadFailed()).toBe(true);
    expect(store.hero().title).toBe('Town of Wiley');
    expect(window.localStorage.getItem(CMS_SNAPSHOT_STORAGE_KEY)).toBeNull();

    httpTesting.verify();
  });
});
