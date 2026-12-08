import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MessageService, type MegaMenuItem } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { APP_COPY } from './app-copy';
import { App } from './app';
import { routes } from './app.routes';
import { IT_ADMIN_COPY } from './cms-admin/cms-admin-it-copy';
import { buildAppSyncQueriesConsoleUrl } from './clerk-setup/appsync-console-url';
import { flushBuildCmsSnapshotNotFound, flushCmsSnapshotAndWait } from './cms-test-support';
import { nwsApiHttpInterceptor, nwsApiRetryInterceptor } from './nws-api-http.interceptor';
import { clearCmsCache } from './site-cms-content';
import {
  LocalizedWeatherPanel,
  type HomepageWeatherAlert,
} from './weather-panel/localized-weather-panel';
import { WeatherProxyShareService } from './weather-panel/weather-proxy-share';
import { WILEY_THEME_PRESET } from './wiley-theme-preset';

interface TestRuntimeConfig {
  clerkSetup?: {
    clerkName?: string;
    awsAccountId?: string;
    amplifyAppId?: string;
    awsRegion?: string;
    awsConsoleUrl?: string;
    studioUrl?: string;
    cfDistributionId?: string;
    s3Bucket?: string;
  };
  payments?: {
    paystar?: {
      mode?: 'none' | 'hosted' | 'api';
      portalUrl?: string;
      apiEndpoint?: string;
    };
  };
  cms?: {
    appSync?: {
      region?: string;
      apiEndpoint?: string;
      apiKey?: string;
    };
  };
  weather?: {
    apiEndpoint?: string;
    allowBrowserFallback?: boolean;
    alertSignup?: {
      enabled?: boolean;
      apiEndpoint?: string;
    };
  };
  e2e?: {
    staffAuth?: boolean;
  };
}

/** Render @defer blocks to Complete so viewport-triggered homepage sections appear in tests. */
async function flushDeferBlocksToComplete(fixture: ComponentFixture<App>): Promise<void> {
  const blocks = await fixture.getDeferBlocks();
  if (blocks.length === 0) {
    return;
  }
  for (const block of blocks) {
    await block.render(DeferBlockState.Complete);
  }
  fixture.detectChanges();
}

describe('App', () => {
  let httpTesting: HttpTestingController;
  const runtimeWindow = window as Window & {
    __TOW_RUNTIME_CONFIG__?: TestRuntimeConfig;
    __TOW_RUNTIME_CONFIG_OVERRIDE__?: TestRuntimeConfig;
  };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    clearCmsCache();
    window.localStorage.setItem('tow-site-language', 'en');
    window.localStorage.setItem('tow-color-scheme', 'light');
    await TestBed.configureTestingModule({
      imports: [App, LocalizedWeatherPanel],
      providers: [
        provideHttpClient(withInterceptors([nwsApiHttpInterceptor, nwsApiRetryInterceptor])),
        provideHttpClientTesting(),
        provideRouter(routes),
        provideAnimations(),
        MessageService,
        providePrimeNG({
          theme: {
            preset: WILEY_THEME_PRESET,
            options: {
              prefix: 'p',
              darkModeSelector: '.wiley-dark',
              cssLayer: {
                name: 'primeng',
                order: 'theme, base, primeng',
              },
            },
          },
          ripple: true,
          inputVariant: 'outlined',
          zIndex: {
            modal: 1100,
            overlay: 1000,
            menu: 1000,
            tooltip: 1100,
          },
        }),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(WeatherProxyShareService).clear();

    // Route all weather calls through the local proxy by default so tests get
    // a single, synchronous HTTP exchange instead of the multi-step NWS chain.
    runtimeWindow.__TOW_RUNTIME_CONFIG__ = {
      weather: {
        apiEndpoint: '/api/weather/nws',
        allowBrowserFallback: false,
        alertSignup: {
          enabled: false,
          apiEndpoint: '',
        },
      },
    };
  });

  afterEach(() => {
    flushPendingWeatherRequests();
    TestBed.inject(WeatherProxyShareService).clear();
    delete runtimeWindow.__TOW_RUNTIME_CONFIG__;
    delete runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__;
    clearCmsCache();
    window.localStorage.removeItem('tow-site-language');
    window.localStorage.removeItem('tow-color-scheme');
    document.documentElement.classList.remove('wiley-dark');
    window.history.replaceState({}, '', '/');
    vi.clearAllMocks();
    httpTesting.verify();
    TestBed.resetTestingModule();
  });

  it('should create the app', async () => {
    const fixture = TestBed.createComponent(LocalizedWeatherPanel);
    fixture.detectChanges();
    await flushWeatherRequests();
    const app = fixture.componentInstance;

    expect(app).toBeTruthy();
  });

  it('should render the English homepage by default', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();
    await flushDeferBlocksToComplete(fixture);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('h1')?.textContent).toContain('Town of Wiley');
    expect(document.title).toContain('Official Website');
    expect(compiled.querySelector('#top-tasks h2')?.textContent).toContain('How do I');
    const expectedTopTaskTitles = APP_COPY.en.topTasks.map((task) => task.title);
    const topTasksModel = (
      fixture.componentInstance as unknown as {
        topTasks: () => typeof APP_COPY.en.topTasks;
      }
    ).topTasks();
    expect(topTasksModel.map((task) => task.title)).toEqual(expectedTopTaskTitles);

    const taskAnchors = compiled.querySelectorAll('a.task-card');
    expect(taskAnchors.length).toBe(expectedTopTaskTitles.length);
    for (const anchor of taskAnchors) {
      expect(anchor.hasAttribute('aria-labelledby')).toBe(false);
    }

    const mobileMenuButton = compiled.querySelector('.mobile-menu-button');
    expect(mobileMenuButton?.getAttribute('aria-label')).toBe(APP_COPY.en.mobileMenuLabel);
    expect(mobileMenuButton?.textContent).toContain(APP_COPY.en.mobileMenuLabel);

    const townLogo = compiled.querySelector('a.town-logo');
    expect(townLogo?.hasAttribute('aria-label')).toBe(false);
    expect(townLogo?.textContent).toContain('Town of Wiley');

    const primaryNav = compiled.querySelector('[data-testid="homepage-section-nav"]');
    expect(primaryNav).not.toBeNull();
    const component = fixture.componentInstance as App & { menuItems: () => MegaMenuItem[] };
    expect(component.menuItems().length).toBeGreaterThanOrEqual(7);
    expect(compiled.textContent).toContain('View all news');
    expect(compiled.textContent).toContain('Meetings and calendar');
    expect(compiled.querySelector('a.task-card[href="/contact"]')?.textContent).toContain(
      'Contact the Town Clerk',
    );
    expect(
      compiled.querySelector('a.task-card--featured[href="/ordinances"]')?.textContent,
    ).toContain('Ask about a town ordinance');
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toContain(
      'resident services, weather alerts, meetings, notices, and Town Hall contacts',
    );
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toContain(
      'Town of Wiley | Official Website',
    );
    expect(compiled.querySelector('#accessibility')).toBeNull();
    expect(compiled.querySelector('#search-panel')).not.toBeNull();
    expect(compiled.querySelector('#search-panel h2')?.textContent).toContain(
      'Search Wiley services',
    );
    const clerkChip = compiled.querySelector('#search-panel a.search-suggestion[href="/contact"]');
    expect(clerkChip?.textContent?.trim()).toBe('Contact the Town Clerk');
    expect(compiled.querySelector('.footer-links a[href="/accessibility"]')?.textContent).toContain(
      'Accessibility statement',
    );
    const main = compiled.querySelector('main#main-content');
    const footer = compiled.querySelector('footer[role="contentinfo"]');
    expect(footer).not.toBeNull();
    expect(main?.contains(footer)).toBe(false);
    expect(compiled.querySelector('.site-footer__attestation-name')?.textContent).toContain(
      'Built by Mayor Steve McKitrick',
    );
    expect(compiled.querySelector('.site-footer__attestation-body')?.textContent).toContain(
      'Grok from xAI',
    );
  }, 45000);

  it('should expose navigable resident-services submenu targets in the mega menu model', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const component = fixture.componentInstance as App & {
      menuItems: () => MegaMenuItem[];
    };

    const servicesMenu = component.menuItems().find((item) => item.label === 'Services');

    expect(component.menuItems().every((item) => item['root'] === true)).toBe(true);
    expect(servicesMenu).toBeDefined();
    expect(servicesMenu?.items).toHaveLength(2);

    /** Matches megaMenuColumn() in app.ts: each overlay column is `[{ items: leafLinks[] }]`. */
    const firstColumnGroup = servicesMenu?.items?.[0]?.[0];
    const secondColumnGroup = servicesMenu?.items?.[1]?.[0];

    expect(firstColumnGroup?.items).toMatchObject([
      {
        label: 'Online Payments',
        routerLink: '/pay-bill',
      },
      {
        label: 'Report Street/Utility Issue',
        routerLink: ['/services'],
        fragment: 'issue-report',
      },
      {
        label: 'Resident services',
        routerLink: '/services',
      },
    ]);
    expect(secondColumnGroup?.items).toMatchObject([
      {
        label: 'Meetings & documents',
        routerLink: '/meetings',
      },
      {
        label: 'Municipal code assistant',
        routerLink: '/ordinances',
      },
      {
        label: 'Open the full town calendar',
        routerLink: '/meetings',
        fragment: 'calendar',
      },
    ]);
    expect(secondColumnGroup?.label).toBe('Meetings & documents');
  });

  it('should keep non-core public routes lazy-loaded or redirected', () => {
    const lazyLeafRoutes = routes.filter(
      (route) =>
        route.path !== '' &&
        route.redirectTo == null &&
        route.path !== '**' &&
        route.path !== 'notices',
    );
    expect(lazyLeafRoutes.every((route) => Boolean(route.loadComponent))).toBe(true);

    const recordsRoute = routes.find((route) => route.path === 'records');
    const documentsRoute = routes.find((route) => route.path === 'documents');
    const noticesRoute = routes.find((route) => route.path === 'notices');
    expect(recordsRoute?.redirectTo).toBe('/meetings');
    expect(documentsRoute?.redirectTo).toBe('/meetings');
    expect(noticesRoute?.canActivate?.length).toBeGreaterThan(0);
    expect(noticesRoute?.loadComponent).toBeUndefined();
  });

  it('should invoke the MegaMenu command exactly once and suppress the default anchor behavior', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const component = fixture.componentInstance as App & {
      activateMegaMenuItem: (
        item: { command?: (event: unknown) => void },
        event: MouseEvent,
      ) => void;
    };
    const command = vi.fn();
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    const event = {
      preventDefault,
      stopPropagation,
    } as unknown as MouseEvent;

    component.activateMegaMenuItem({ command }, event);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(command).toHaveBeenCalledTimes(1);
    expect(command).toHaveBeenCalledWith(event);
  });

  it('should leave an uncancelled mega menu click to RouterLink', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    const component = fixture.componentInstance as App & {
      onMegaMenuLeafClick: (item: MegaMenuItem, event: MouseEvent) => void;
    };

    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    component.onMegaMenuLeafClick(
      { label: 'Test', routerLink: ['/services'], fragment: 'payment-help' },
      event,
    );

    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('should still navigate when the mega menu already cancelled the click', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    const component = fixture.componentInstance as App & {
      onMegaMenuLeafClick: (item: MegaMenuItem, event: MouseEvent) => void;
    };

    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    event.preventDefault();

    component.onMegaMenuLeafClick(
      { label: 'Online Payments', routerLink: ['/pay-bill'], fragment: 'payment-help' },
      event,
    );

    expect(navigateSpy).toHaveBeenCalledWith(['/pay-bill'], { fragment: 'payment-help' });
  });

  it('should not programmatically navigate on mega menu leaf click when Ctrl is held', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    const component = fixture.componentInstance as App & {
      onMegaMenuLeafClick: (item: MegaMenuItem, event: MouseEvent) => void;
    };

    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    });

    component.onMegaMenuLeafClick({ label: 'Test', routerLink: ['/weather'] }, event);

    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('should expose the meetings calendar jump link on the homepage', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await flushWeatherRequests();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;

    const calendarJump = compiled.querySelector('a.text-link[href="/meetings#calendar"]');
    expect(calendarJump?.textContent).toContain('Open the full town calendar');
  });

  it('should map published CMS events into shell calendar search items', async () => {
    // Public site loads events from CDN snapshot (not live AppSync). Flush a
    // snapshot with a known event so the shell search index can surface it.
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    // normalizeEvents only keeps upcoming events (end >= now). Use a far-future day.
    const springCleanupEvent = {
      id: 'spring-cleanup-day',
      title: 'Spring Cleanup Day',
      description: 'Bring brush, yard debris, and approved bulk items to the collection site.',
      location: 'Wiley Community Park',
      start: '2026-12-15T10:00:00-07:00',
      end: '2026-12-15T13:00:00-07:00',
      active: true,
    };

    for (let attempt = 0; attempt < 4; attempt += 1) {
      for (const request of httpTesting.match((req) => req.url.includes('/cms-snapshot.json'))) {
        request.flush({
          version: 1,
          savedAt: '2026-07-27T12:00:00.000Z',
          siteSettings: null,
          alertBannerRecords: [],
          noticeRecords: [],
          eventRecords: [springCleanupEvent],
          contactRecords: [],
          businessRecords: [],
          publicDocumentRecords: [],
          externalNewsLinkRecords: [],
          leadershipRosterRecords: [],
          siteCopyRecords: [],
        });
      }
      for (const request of httpTesting.match((req) => req.url.includes('/cms-revision.json'))) {
        request.flush({
          version: 1,
          revision: 'test-spring-cleanup',
          savedAt: '2026-07-27T12:00:00.000Z',
        });
      }
      await Promise.resolve();
    }

    fixture.detectChanges();
    await fixture.whenStable();

    const component = fixture.componentInstance as App & {
      calendarItems: () => { title: string; startDate: Date; endDate: Date }[];
    };

    expect(component.calendarItems()[0]?.title).toBe('Spring Cleanup Day');
    expect(component.calendarItems()[0]?.startDate.toISOString()).toBe('2026-12-15T17:00:00.000Z');
  });

  it('should render published CMS events in the meetings card list', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const springCleanupEvent = {
      id: 'spring-cleanup-day',
      title: 'Spring Cleanup Day',
      description: 'Bring brush, yard debris, and approved bulk items to the collection site.',
      location: 'Wiley Community Park',
      start: '2026-12-15T10:00:00-07:00',
      end: '2026-12-15T13:00:00-07:00',
      active: true,
    };

    for (let attempt = 0; attempt < 4; attempt += 1) {
      for (const request of httpTesting.match((req) => req.url.includes('/cms-snapshot.json'))) {
        request.flush({
          version: 1,
          savedAt: '2026-07-27T12:00:00.000Z',
          siteSettings: null,
          alertBannerRecords: [],
          noticeRecords: [],
          eventRecords: [springCleanupEvent],
          contactRecords: [],
          businessRecords: [],
          publicDocumentRecords: [],
          externalNewsLinkRecords: [],
          leadershipRosterRecords: [],
          siteCopyRecords: [],
        });
      }
      for (const request of httpTesting.match((req) => req.url.includes('/cms-revision.json'))) {
        request.flush({
          version: 1,
          revision: 'test-spring-cleanup',
          savedAt: '2026-07-27T12:00:00.000Z',
        });
      }
      await Promise.resolve();
    }

    await TestBed.inject(Router).navigateByUrl('/meetings');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const nextUp = compiled.querySelector('#meetings-next');
    expect(nextUp?.textContent ?? '').toContain('Spring Cleanup Day');
    expect(nextUp?.querySelector('.meeting-location')?.textContent ?? '').toContain(
      'Wiley Community Park',
    );
    expect(compiled.querySelector('.meetings-table')).toBeNull();
    expect(compiled.querySelector('#calendar')).not.toBeNull();
  });

  it('should render a link to /pay-bill from the services payment panel', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/services');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const payBillLink = compiled.querySelector(
      '[data-testid="resident-service-payment"]',
    ) as HTMLAnchorElement | null;

    expect(payBillLink).not.toBeNull();
    expect(payBillLink?.getAttribute('href') ?? '').toContain('/pay-bill');
    expect(compiled.querySelector('#payment-help')).toBeNull();
  });

  it('should use the configured weather proxy when available', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      weather: {
        apiEndpoint: '/api/weather/nws',
        allowBrowserFallback: false,
      },
    };

    const fixture = TestBed.createComponent(LocalizedWeatherPanel);
    fixture.detectChanges();

    httpTesting.expectOne('/api/weather/nws').flush({
      locationLabel: 'Wiley, CO',
      updatedAt: '2026-03-22T12:57:10+00:00',
      periods: [
        {
          name: 'Today',
          startTime: '2026-03-22T09:00:00-06:00',
          isDaytime: true,
          temperature: 67,
          temperatureUnit: 'F',
          probabilityOfPrecipitation: { value: 1 },
          windSpeed: '15 to 20 mph',
          windDirection: 'NE',
          icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
          shortForecast: 'Partly Sunny',
          detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
        },
      ],
      alerts: [],
    });

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.weather-source')?.textContent).toContain('servicio AWS');
  });

  it('should render the severe weather signup form when signup runtime config is enabled', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    runtimeWindow.__TOW_RUNTIME_CONFIG__ = {
      weather: {
        apiEndpoint: '/api/weather/nws',
        allowBrowserFallback: false,
        alertSignup: {
          enabled: true,
          apiEndpoint: 'https://alerts.example.com',
        },
      },
    };

    const fixture = TestBed.createComponent(LocalizedWeatherPanel);
    fixture.detectChanges();

    httpTesting.expectOne('/api/weather/nws').flush({
      locationLabel: 'Wiley, CO',
      updatedAt: '2026-03-22T12:57:10+00:00',
      periods: [
        {
          name: 'Today',
          startTime: '2026-03-22T09:00:00-06:00',
          isDaytime: true,
          temperature: 67,
          temperatureUnit: 'F',
          probabilityOfPrecipitation: { value: 1 },
          windSpeed: '15 to 20 mph',
          windDirection: 'NE',
          icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
          shortForecast: 'Partly Sunny',
          detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
        },
      ],
      alerts: [],
    });

    await Promise.resolve();
    await Promise.resolve();
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance as LocalizedWeatherPanel & {
      isAlertSignupEnabled: () => boolean;
      alertSignupSubmitLabel: () => string;
      alertSignupLanguageLabel: () => string;
      alertSignupChannel: () => string;
      updateAlertSignupLanguage: (value: string) => void;
    };

    expect(component.isAlertSignupEnabled()).toBe(true);
    expect(component.alertSignupSubmitLabel()).toBe('Suscribirse a alertas');
    expect(component.alertSignupLanguageLabel()).toBe('English');
    expect(component.alertSignupChannel()).toBe('sms');

    component.updateAlertSignupLanguage('es');
    fixture.detectChanges();

    expect(component.alertSignupLanguageLabel()).toBe('Espanol');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Idioma de la alerta');
  });

  it('should elevate active NWS alerts into the homepage banner', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    // Force the browser NWS chain so this test exercises api.weather.gov parsing
    // independent of the production proxy path.
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      weather: {
        apiEndpoint: '',
        allowBrowserFallback: true,
      },
    };

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    httpTesting.expectOne('https://api.weather.gov/points/38.154,-102.72').flush({
      properties: { forecastZone: 'https://api.weather.gov/zones/forecast/COZ098' },
    });
    await Promise.resolve();
    httpTesting.expectOne('https://api.weather.gov/alerts/active?zone=COZ098').flush({
      features: [
        {
          properties: {
            event: 'Severe Thunderstorm Warning',
            headline: 'Severe Thunderstorm Warning issued March 22 at 7:15 PM MDT.',
            severity: 'Severe',
            urgency: 'Immediate',
            instruction: 'Move indoors and stay away from windows until the storm passes.',
            expires: '2026-03-22T20:00:00-06:00',
          },
        },
      ],
    });
    // Allow the loadAlert() async chain to process the response before change detection.
    await Promise.resolve();

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.site-alert--nws .site-alert-headline')?.textContent).toContain(
      'Servicio Nacional',
    );
    expect(compiled.querySelector('.site-alert--nws .site-alert-title')?.textContent).toContain(
      'Severe Thunderstorm Warning',
    );
    expect(compiled.querySelector('.site-alert--nws .site-alert-detail')?.textContent).toContain(
      'Severe Thunderstorm Warning issued',
    );
  });

  it('should elevate active NWS alerts into the homepage banner from the configured proxy', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const proxyPayload = {
      locationLabel: 'Wiley, CO',
      updatedAt: '2026-03-22T12:57:10+00:00',
      periods: [
        {
          name: 'Today',
          startTime: '2026-03-22T09:00:00-06:00',
          isDaytime: true,
          temperature: 67,
          temperatureUnit: 'F',
          probabilityOfPrecipitation: { value: 1 },
          windSpeed: '15 to 20 mph',
          windDirection: 'NE',
          icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
          shortForecast: 'Partly Sunny',
          detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
        },
      ],
      alerts: [
        {
          event: 'Severe Thunderstorm Warning',
          headline: 'Severe Thunderstorm Warning issued March 22 at 7:15 PM MDT.',
          severity: 'Severe',
          urgency: 'Immediate',
          instruction: 'Move indoors and stay away from windows until the storm passes.',
          expires: '2026-03-22T20:00:00-06:00',
        },
      ],
    };

    const proxyRequest = await waitForRequest('/api/weather/nws');
    proxyRequest.flush(proxyPayload);
    await Promise.resolve();
    await Promise.resolve();

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.site-alert--nws .site-alert-headline')?.textContent).toContain(
      'Servicio Nacional',
    );
    expect(compiled.querySelector('.site-alert--nws .site-alert-title')?.textContent).toContain(
      'Severe Thunderstorm Warning',
    );
    expect(compiled.querySelector('.site-alert--nws .site-alert-detail')?.textContent).toContain(
      'Severe Thunderstorm Warning issued',
    );
  });

  it('should hide the NWS banner when dismissed and show again when the alert payload changes', async () => {
    window.localStorage.setItem('tow-site-language', 'en');

    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      weather: {
        apiEndpoint: '',
        allowBrowserFallback: true,
      },
    };

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    httpTesting.expectOne('https://api.weather.gov/points/38.154,-102.72').flush({
      properties: { forecastZone: 'https://api.weather.gov/zones/forecast/COZ098' },
    });
    await Promise.resolve();
    httpTesting.expectOne('https://api.weather.gov/alerts/active?zone=COZ098').flush({
      features: [
        {
          properties: {
            event: 'Frost Advisory',
            headline:
              'Frost Advisory issued May 1 at 6:56 PM MDT until May 2 at 8:00 AM MDT by NWS Pueblo CO.',
            severity: 'Minor',
            urgency: 'Expected',
            instruction:
              'Protect sensitive plants from frost; cover or bring indoors where possible.',
          },
        },
      ],
    });
    await Promise.resolve();

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.site-alert--nws')).not.toBeNull();

    const dismiss = compiled.querySelector(
      'button[aria-label="Dismiss weather alert"]',
    ) as HTMLButtonElement | null;
    expect(dismiss).not.toBeNull();
    dismiss!.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.site-alert--nws')).toBeNull();

    const inst = fixture.componentInstance as unknown as {
      updateHomepageWeatherAlert(alert: HomepageWeatherAlert | null): void;
    };
    inst.updateHomepageWeatherAlert({
      total: 1,
      event: 'Frost Advisory',
      headline:
        'Frost Advisory issued May 2 at 9:00 PM MDT until May 3 at 8:00 AM MDT by NWS Pueblo CO.',
      severity: 'Minor',
      urgency: 'Expected',
      instruction: 'Protect sensitive plants from frost; cover or bring indoors where possible.',
      forecastUrl: 'https://forecast.weather.gov/MapClick.php?lat=38.155356&lon=-102.719248',
    });
    fixture.detectChanges();

    expect(compiled.querySelector('.site-alert--nws')).not.toBeNull();
  });

  it('should not show emergency alert copy when NWS has no active alerts', async () => {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      weather: {
        apiEndpoint: '',
        allowBrowserFallback: true,
      },
    };

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    httpTesting.expectOne('https://api.weather.gov/points/38.154,-102.72').flush({
      properties: { forecastZone: 'https://api.weather.gov/zones/forecast/COZ098' },
    });
    await Promise.resolve();
    httpTesting.expectOne('https://api.weather.gov/alerts/active?zone=COZ098').flush({
      features: [],
    });
    await Promise.resolve();

    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.site-alert--nws')).toBeNull();
    expect(compiled.querySelector('.site-alert-slot--live-nws')).toBeNull();
    expect(compiled.textContent).not.toContain('Urgent town update');
    expect(compiled.textContent).not.toContain('Weather alerts load here');
  });

  it('should render the clerk editor on the admin path', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await settleAdminRoute(fixture);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.cms-title')?.textContent).toContain('Update the Town website');
    expect(compiled.textContent).toContain('Post news or notice');
    expect(compiled.textContent).toContain('Add meeting or event');
    expect(compiled.textContent).toContain('Document publishing');
    expect(compiled.textContent).toContain('Edit content');
    expect(compiled.querySelector('[data-testid="cms-task-post-notice"]')).toBeTruthy();
  });

  it('should render the Deb Dillon setup details on the admin hub path', async () => {
    const appSyncQueriesUrl = buildAppSyncQueriesConsoleUrl('us-east-2');
    runtimeWindow.__TOW_RUNTIME_CONFIG__ = {
      clerkSetup: {
        clerkName: 'Deb Dillon',
        awsAccountId: '818904800844',
        amplifyAppId: '',
        awsRegion: 'us-east-2',
        awsConsoleUrl: 'https://us-east-2.console.aws.amazon.com/',
        studioUrl: appSyncQueriesUrl,
        cfDistributionId: 'E19PUUL2H76CZA',
        s3Bucket: 'townofwiley-static-site',
      },
    };

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await settleAdminRoute(fixture);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.cms-title')?.textContent).toContain('Update the Town website');
    expect(compiled.textContent).toContain('What do you want to update?');
    expect(compiled.textContent).toContain('E19PUUL2H76CZA');
    expect(compiled.textContent).toContain('okoh3v23ord33kuggsg3p5n4sm');
    expect(compiled.textContent).toContain('Technical details');
    expect(compiled.textContent).toContain('Setup values (IT)');
    expect(compiled.textContent).toContain('You do not need this section for day-to-day edits.');
    expect(compiled.textContent).not.toContain(IT_ADMIN_COPY.connectionBody);
    expect(compiled.textContent).not.toContain(IT_ADMIN_COPY.refreshFromDatabaseHelp);

    const advanced = compiled.querySelector<HTMLDetailsElement>('#advanced');
    expect(advanced?.open).toBe(false);
    expect(
      compiled.querySelector('[data-testid="cms-connection-help"]')?.getAttribute('aria-label'),
    ).toBe(IT_ADMIN_COPY.connectionBody);
    expect(
      compiled.querySelector('[data-testid="cms-clear-cache-help"]')?.getAttribute('aria-label'),
    ).toBe(IT_ADMIN_COPY.clearWebsiteCacheHelp);
    expect(
      compiled.querySelector('[data-testid="cms-refresh-help"]')?.getAttribute('aria-label'),
    ).toBe(IT_ADMIN_COPY.refreshFromDatabaseHelp);

    const awsLink = compiled.querySelector('[data-testid="cms-aws-console"]');
    expect(awsLink?.getAttribute('href')).toBe('https://us-east-2.console.aws.amazon.com/');
    expect(awsLink?.getAttribute('target')).toBe('_blank');
    expect(awsLink?.getAttribute('rel')).toContain('noopener');
    expect(compiled.textContent).toContain('Test connection');
    expect(compiled.textContent).toContain('Clear saved website copy');
    expect(compiled.textContent).toContain('Refresh from database');

    const editorLink = compiled.querySelector('[data-testid="cms-snapshot-open-editor"]');
    expect(editorLink?.getAttribute('href')).toBe(appSyncQueriesUrl);
    expect(editorLink?.getAttribute('target')).toBe('_blank');
    expect(advanced?.querySelectorAll('.cms-copy-button').length).toBe(5);
  });

  it('should redirect the clerk setup document fragment to the admin document tab', async () => {
    enableE2eStaffAuth();
    // Pre-set the hash so the legacy redirect preserves the intended admin tab.
    window.history.replaceState({}, '', '/clerk-setup#documents');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/clerk-setup#documents');
    fixture.detectChanges();
    await fixture.whenStable();
    for (const request of httpTesting.match('/cms-inventory.json')) {
      request.flush({
        version: 1,
        discoveredAt: '2026-01-01T00:00:00.000Z',
        models: [],
      });
    }
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(TestBed.inject(Router).url).toBe('/admin#documents');
    expect(compiled.textContent).toContain('Document publishing');
    expect(compiled.querySelector('[data-testid="cms-meeting-document-upload"]')).toBeTruthy();
    expect(compiled.textContent).toContain('Upload a meeting agenda or packet');
    expect(compiled.textContent).not.toContain('Add a form or PDF');
  });

  it('should expose document publishing via jump nav on the admin hub', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await settleAdminRoute(fixture);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.cms-jump-nav a[href="/admin#documents"]')?.getAttribute('href')).toBe(
      '/admin#documents',
    );
    expect(compiled.querySelector('.cms-jump-nav a[href="/admin#start"]')?.getAttribute('href')).toBe(
      '/admin#start',
    );
    expect(compiled.querySelector('#start')).not.toBeNull();
    expect(compiled.querySelector('#documents')).not.toBeNull();
    expect(compiled.querySelector('a[href*="townofwiley.gov"]')).not.toBeNull();
  });

  it('should redirect /documents to the meetings archive', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/documents');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/meetings');
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-testid="meeting-documents-archive"]')).not.toBeNull();
  });

  it('should redirect /calendar to meetings', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/calendar');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/meetings');
  });

  it('should redirect /report to services issue report', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/report');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/services#issue-report');
  });

  it('should fall back to the public NWS feed when the configured proxy fails', async () => {
    window.localStorage.setItem('tow-site-language', 'es');

    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      weather: {
        apiEndpoint: '/api/weather/nws',
        allowBrowserFallback: true,
      },
    };

    const fixture = TestBed.createComponent(LocalizedWeatherPanel);
    fixture.detectChanges();

    httpTesting.expectOne('/api/weather/nws').flush('proxy unavailable', {
      status: 502,
      statusText: 'Bad Gateway',
    });

    await flushWeatherRequests();
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('volvio al canal publico del Servicio Nacional');
  });

  interface AlertFeature {
    properties: {
      event: string;
      headline?: string;
      severity?: string;
      urgency?: string;
      description?: string;
      instruction?: string;
      expires?: string;
    };
  }

  function enableE2eStaffAuth(): void {
    runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ = {
      ...(runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__ ?? {}),
      e2e: {
        ...(runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__?.e2e ?? {}),
        staffAuth: true,
      },
    };
  }

  async function settleAdminRoute(fixture: ComponentFixture<App>): Promise<void> {
    enableE2eStaffAuth();
    await TestBed.inject(Router).navigateByUrl('/admin');
    fixture.detectChanges();
    await fixture.whenStable();
    for (const request of httpTesting.match('/cms-inventory.json')) {
      request.flush({
        version: 1,
        discoveredAt: '2026-01-01T00:00:00.000Z',
        models: [],
      });
    }
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /**
   *
   * By default the test suite configures the proxy endpoint so the weather panel
   * and homepage alert primer each issue GET /api/weather/nws (primer uses the proxy
   * when configured, matching production).
   * the proxy or the multi-step NWS direct chain is active and handles both.
   *
   * For the "fall back" scenario: the test manually flushes the proxy with a
   * 502 before calling this helper, so the proxy slot is already consumed.
   * When allowBrowserFallback is true, this helper falls through to the
   * three-step NWS direct chain (points → forecast → alerts).
   */
  async function flushWeatherRequests(alertFeatures: AlertFeature[] = []): Promise<void> {
    await flushCmsSnapshotAndWait(httpTesting);

    const effectiveWeather = {
      ...(runtimeWindow.__TOW_RUNTIME_CONFIG__?.weather ?? {}),
      ...(runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__?.weather ?? {}),
    };
    const proxyEndpoint =
      typeof effectiveWeather.apiEndpoint === 'string' ? effectiveWeather.apiEndpoint : '';

    if (proxyEndpoint) {
      const proxyReqs = httpTesting.match(proxyEndpoint);

      if (proxyReqs.length > 0) {
        // Proxy request is pending — flush it with the canonical proxy response.
        for (const req of proxyReqs) {
          req.flush({
            locationLabel: 'Wiley, CO',
            updatedAt: '2026-03-22T12:57:10+00:00',
            periods: [
              {
                name: 'Today',
                startTime: '2026-03-22T09:00:00-06:00',
                isDaytime: true,
                temperature: 67,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 1 },
                windSpeed: '15 to 20 mph',
                windDirection: 'NE',
                icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
                shortForecast: 'Partly Sunny',
                detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
              },
              {
                name: 'Tonight',
                startTime: '2026-03-22T18:00:00-06:00',
                isDaytime: false,
                temperature: 36,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 1 },
                windSpeed: '5 to 15 mph',
                windDirection: 'ESE',
                icon: 'https://api.weather.gov/icons/land/night/bkn?size=medium',
                shortForecast: 'Mostly Cloudy',
                detailedForecast: 'Mostly cloudy, with a low around 36.',
              },
              {
                name: 'Monday',
                startTime: '2026-03-23T06:00:00-06:00',
                isDaytime: true,
                temperature: 73,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 0 },
                windSpeed: '10 to 30 mph',
                windDirection: 'SE',
                icon: 'https://api.weather.gov/icons/land/day/wind_bkn?size=medium',
                shortForecast: 'Partly Sunny',
                detailedForecast: 'Partly sunny, with a high near 73.',
              },
              {
                name: 'Monday Night',
                startTime: '2026-03-23T18:00:00-06:00',
                isDaytime: false,
                temperature: 36,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 2 },
                windSpeed: '5 to 25 mph',
                windDirection: 'SE',
                icon: 'https://api.weather.gov/icons/land/night/wind_sct?size=medium',
                shortForecast: 'Partly Cloudy',
                detailedForecast: 'Partly cloudy, with a low around 36.',
              },
              {
                name: 'Tuesday',
                startTime: '2026-03-24T06:00:00-06:00',
                isDaytime: true,
                temperature: 88,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 0 },
                windSpeed: '5 to 10 mph',
                windDirection: 'SSW',
                icon: 'https://api.weather.gov/icons/land/day/sct?size=medium',
                shortForecast: 'Mostly Sunny',
                detailedForecast: 'Mostly sunny, with a high near 88.',
              },
            ],
            // Proxy returns alerts as a flat array of NwsAlertProperties.
            alerts: alertFeatures.map((f) => f.properties),
          });
        }
      } else if (effectiveWeather.allowBrowserFallback) {
        // Proxy was already consumed by the test (e.g. flushed with 502).
        // Give the error handler one microtask to schedule the NWS fallback.
        await Promise.resolve();
        await flushNWSDirectChain(alertFeatures);
      }
      // else: proxy configured, no fallback — nothing else to flush.
    } else {
      await flushNWSDirectChain(alertFeatures);
    }
  }

  /** Flush the three-step NWS direct chain: points → forecast → alerts. */
  async function flushNWSDirectChain(alertFeatures: AlertFeature[] = []): Promise<void> {
    const pointRequest = await waitForRequest('https://api.weather.gov/points/38.154,-102.72');

    pointRequest.flush({
      properties: {
        forecast: 'https://api.weather.gov/gridpoints/PUB/162,56/forecast',
        forecastZone: 'https://api.weather.gov/zones/forecast/COZ098',
        relativeLocation: {
          properties: {
            city: 'Wiley',
            state: 'CO',
          },
        },
      },
    });

    await Promise.resolve();

    const forecastRequest = await waitForRequest(
      'https://api.weather.gov/gridpoints/PUB/162,56/forecast',
    );
    forecastRequest.flush({
      properties: {
        updatedAt: '2026-03-22T12:57:10+00:00',
        periods: [
          {
            name: 'Today',
            startTime: '2026-03-22T09:00:00-06:00',
            isDaytime: true,
            temperature: 67,
            temperatureUnit: 'F',
            probabilityOfPrecipitation: { value: 1 },
            windSpeed: '15 to 20 mph',
            windDirection: 'NE',
            icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
            shortForecast: 'Partly Sunny',
            detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
          },
          {
            name: 'Tonight',
            startTime: '2026-03-22T18:00:00-06:00',
            isDaytime: false,
            temperature: 36,
            temperatureUnit: 'F',
            probabilityOfPrecipitation: { value: 1 },
            windSpeed: '5 to 15 mph',
            windDirection: 'ESE',
            icon: 'https://api.weather.gov/icons/land/night/bkn?size=medium',
            shortForecast: 'Mostly Cloudy',
            detailedForecast: 'Mostly cloudy, with a low around 36.',
          },
          {
            name: 'Monday',
            startTime: '2026-03-23T06:00:00-06:00',
            isDaytime: true,
            temperature: 73,
            temperatureUnit: 'F',
            probabilityOfPrecipitation: { value: 0 },
            windSpeed: '10 to 30 mph',
            windDirection: 'SE',
            icon: 'https://api.weather.gov/icons/land/day/wind_bkn?size=medium',
            shortForecast: 'Partly Sunny',
            detailedForecast: 'Partly sunny, with a high near 73.',
          },
          {
            name: 'Monday Night',
            startTime: '2026-03-23T18:00:00-06:00',
            isDaytime: false,
            temperature: 36,
            temperatureUnit: 'F',
            probabilityOfPrecipitation: { value: 2 },
            windSpeed: '5 to 25 mph',
            windDirection: 'SE',
            icon: 'https://api.weather.gov/icons/land/night/wind_sct?size=medium',
            shortForecast: 'Partly Cloudy',
            detailedForecast: 'Partly cloudy, with a low around 36.',
          },
          {
            name: 'Tuesday',
            startTime: '2026-03-24T06:00:00-06:00',
            isDaytime: true,
            temperature: 88,
            temperatureUnit: 'F',
            probabilityOfPrecipitation: { value: 0 },
            windSpeed: '5 to 10 mph',
            windDirection: 'SSW',
            icon: 'https://api.weather.gov/icons/land/day/sct?size=medium',
            shortForecast: 'Mostly Sunny',
            detailedForecast: 'Mostly sunny, with a high near 88.',
          },
        ],
      },
    });

    const alertsRequest = await waitForRequest('https://api.weather.gov/alerts/active?zone=COZ098');
    alertsRequest.flush({ features: alertFeatures });

    await Promise.resolve();
  }

  async function waitForRequest(url: string): Promise<TestRequest> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const matches = httpTesting.match(url);

      if (matches.length) {
        return matches[0];
      }

      await Promise.resolve();
    }

    throw new Error(`Timed out waiting for request: ${url}`);
  }

  function flushPendingWeatherRequests(): void {
    flushBuildCmsSnapshotNotFound(httpTesting);

    for (const request of httpTesting.match('/cms-inventory.json')) {
      request.flush({
        version: 1,
        discoveredAt: '2026-01-01T00:00:00.000Z',
        models: [],
      });
    }

    const directRequests = [
      {
        url: 'https://api.weather.gov/points/38.154,-102.72',
        body: {
          properties: {
            forecast: 'https://api.weather.gov/gridpoints/PUB/162,56/forecast',
            forecastZone: 'https://api.weather.gov/zones/forecast/COZ098',
            relativeLocation: {
              properties: {
                city: 'Wiley',
                state: 'CO',
              },
            },
          },
        },
      },
      {
        url: 'https://api.weather.gov/gridpoints/PUB/162,56/forecast',
        body: {
          properties: {
            updatedAt: '2026-03-22T12:57:10+00:00',
            periods: [
              {
                name: 'Today',
                startTime: '2026-03-22T09:00:00-06:00',
                isDaytime: true,
                temperature: 67,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 1 },
                windSpeed: '15 to 20 mph',
                windDirection: 'NE',
                icon: 'https://api.weather.gov/icons/land/day/bkn?size=medium',
                shortForecast: 'Partly Sunny',
                detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
              },
              {
                name: 'Tonight',
                startTime: '2026-03-22T18:00:00-06:00',
                isDaytime: false,
                temperature: 36,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 1 },
                windSpeed: '5 to 15 mph',
                windDirection: 'ESE',
                icon: 'https://api.weather.gov/icons/land/night/bkn?size=medium',
                shortForecast: 'Mostly Cloudy',
                detailedForecast: 'Mostly cloudy, with a low around 36.',
              },
              {
                name: 'Monday',
                startTime: '2026-03-23T06:00:00-06:00',
                isDaytime: true,
                temperature: 73,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 0 },
                windSpeed: '10 to 30 mph',
                windDirection: 'SE',
                icon: 'https://api.weather.gov/icons/land/day/wind_bkn?size=medium',
                shortForecast: 'Partly Sunny',
                detailedForecast: 'Partly sunny, with a high near 73.',
              },
              {
                name: 'Monday Night',
                startTime: '2026-03-23T18:00:00-06:00',
                isDaytime: false,
                temperature: 36,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 2 },
                windSpeed: '5 to 25 mph',
                windDirection: 'SE',
                icon: 'https://api.weather.gov/icons/land/night/wind_sct?size=medium',
                shortForecast: 'Partly Cloudy',
                detailedForecast: 'Partly cloudy, with a low around 36.',
              },
              {
                name: 'Tuesday',
                startTime: '2026-03-24T06:00:00-06:00',
                isDaytime: true,
                temperature: 88,
                temperatureUnit: 'F',
                probabilityOfPrecipitation: { value: 0 },
                windSpeed: '5 to 10 mph',
                windDirection: 'SSW',
                icon: 'https://api.weather.gov/icons/land/day/sct?size=medium',
                shortForecast: 'Mostly Sunny',
                detailedForecast: 'Mostly sunny, with a high near 88.',
              },
            ],
          },
        },
      },
      {
        url: 'https://api.weather.gov/alerts/active?zone=COZ098',
        body: {
          features: [],
        },
      },
    ];

    for (const requestConfig of directRequests) {
      for (const request of httpTesting.match(requestConfig.url)) {
        request.flush(requestConfig.body);
      }
    }

    const runtimeWeatherConfig = {
      ...(runtimeWindow.__TOW_RUNTIME_CONFIG__?.weather ?? {}),
      ...(runtimeWindow.__TOW_RUNTIME_CONFIG_OVERRIDE__?.weather ?? {}),
    };

    if (typeof runtimeWeatherConfig.apiEndpoint === 'string' && runtimeWeatherConfig.apiEndpoint) {
      for (const request of httpTesting.match(runtimeWeatherConfig.apiEndpoint)) {
        request.flush({
          locationLabel: 'Wiley, CO',
          updatedAt: '2026-03-22T12:57:10+00:00',
          periods: [
            {
              name: 'Today',
              startTime: '2026-03-22T09:00:00-06:00',
              isDaytime: true,
              temperature: 67,
              temperatureUnit: 'F',
              probabilityOfPrecipitation: { value: 1 },
              windSpeed: '15 to 20 mph',
              windDirection: 'NE',
              icon: null,
              shortForecast: 'Partly Sunny',
              detailedForecast: 'Partly sunny, with a high near 67. Northeast wind 15 to 20 mph.',
            },
            {
              name: 'Tonight',
              startTime: '2026-03-22T18:00:00-06:00',
              isDaytime: false,
              temperature: 36,
              temperatureUnit: 'F',
              probabilityOfPrecipitation: { value: 1 },
              windSpeed: '5 to 15 mph',
              windDirection: 'ESE',
              icon: null,
              shortForecast: 'Mostly Cloudy',
              detailedForecast: 'Mostly cloudy, with a low around 36.',
            },
          ],
          alerts: [],
        });
      }
    }

    httpTesting.verify({ ignoreCancelled: true });
  }
});
