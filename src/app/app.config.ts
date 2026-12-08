import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import {
  isActive,
  provideRouter,
  Router,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { MessageService } from 'primeng/api';

import { routes } from './app.routes';
import { GoogleAnalyticsService } from './google-analytics.service';
import { nwsApiHttpInterceptor, nwsApiRetryInterceptor } from './nws-api-http.interceptor';
import { OfflineConnectivityNotifier } from './offline-connectivity.service';
import { WILEY_THEME_PRESET } from './wiley-theme-preset';
import { GlobalErrorHandler } from './global-error-handler';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    MessageService,
    provideBrowserGlobalErrorListeners(),
    // Side-effect services: start SPA page_view + offline toasts without App shell DI.
    provideAppInitializer(() => {
      inject(GoogleAnalyticsService);
      inject(OfflineConnectivityNotifier);
    }),
    provideHttpClient(
      withFetch(),
      withInterceptors([nwsApiHttpInterceptor, nwsApiRetryInterceptor]),
    ),
    provideAnimationsAsync(),
    provideRouter(
      routes,
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled',
      }),
      withViewTransitions({
        onViewTransitionCreated: ({ transition }) => {
          const router = inject(Router);
          const targetUrl = router.currentNavigation()?.finalUrl;
          if (!targetUrl) {
            return;
          }
          const onlyFragmentOrQueryChanged = isActive(targetUrl, router, {
            paths: 'exact',
            matrixParams: 'exact',
            fragment: 'ignored',
            queryParams: 'ignored',
          });
          if (onlyFragmentOrQueryChanged()) {
            transition.skipTransition();
          }
        },
      }),
    ),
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
    provideClientHydration(withEventReplay()),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
