import { Routes } from '@angular/router';
import { staffAuthGuard } from './auth/staff-auth.guard';
import { HomeRouteShell } from './home-route-shell';
import { noticesToNewsGuard } from './notices-page/notices-to-news.guard';

export const routes: Routes = [
  {
    path: 'admin/login',
    loadComponent: () => import('./auth/admin-login.component').then((m) => m.AdminLoginComponent),
  },
  {
    path: 'admin/new-staff',
    loadComponent: () => import('./auth/admin-login.component').then((m) => m.AdminLoginComponent),
    data: { newStaffGuide: true },
  },
  {
    path: 'admin',
    canActivate: [staffAuthGuard],
    loadComponent: () => import('./cms-admin/cms-admin').then((m) => m.CmsAdmin),
  },
  {
    path: 'clerk-setup',
    loadComponent: () =>
      import('./clerk-setup/clerk-setup-redirect').then((m) => m.ClerkSetupRedirect),
  },
  {
    path: 'documents',
    redirectTo: '/meetings',
    pathMatch: 'full',
  },
  {
    path: 'calendar',
    redirectTo: '/meetings',
    pathMatch: 'full',
  },
  {
    path: 'notices',
    canActivate: [noticesToNewsGuard],
    component: HomeRouteShell,
  },
  {
    path: 'meetings',
    loadComponent: () => import('./meetings-page/meetings-page').then((m) => m.MeetingsPage),
  },
  {
    path: 'community-calendar',
    loadComponent: () =>
      import('./community-calendar/community-calendar-redirect').then(
        (m) => m.CommunityCalendarRedirect,
      ),
  },
  {
    path: 'weather',
    loadComponent: () =>
      import('./weather-panel/localized-weather-panel').then((m) => m.LocalizedWeatherPanel),
  },
  {
    path: 'services',
    loadComponent: () =>
      import('./resident-services/resident-services').then((m) => m.ResidentServices),
  },
  {
    path: 'report',
    redirectTo: '/services#issue-report',
    pathMatch: 'full',
  },
  {
    path: 'records',
    redirectTo: '/meetings',
    pathMatch: 'full',
  },
  {
    path: 'businesses',
    loadComponent: () =>
      import('./business-directory/business-directory').then((m) => m.BusinessDirectory),
  },
  {
    path: 'history',
    loadComponent: () => import('./history-page/history-page').then((m) => m.HistoryPage),
  },
  {
    path: 'ordinances',
    loadComponent: () => import('./ordinances/ordinances-page').then((m) => m.OrdinancesPage),
  },
  {
    path: 'pay-bill',
    loadComponent: () =>
      import('./pay-bill/pay-bill-page.component').then((m) => m.PayBillPageComponent),
  },
  {
    path: 'payments',
    redirectTo: '/pay-bill',
    pathMatch: 'full',
  },
  {
    path: 'news',
    loadComponent: () => import('./news/news').then((m) => m.News),
  },
  {
    path: 'contact',
    loadComponent: () => import('./contact-page/contact-page').then((m) => m.ContactPage),
  },
  {
    path: 'accessibility',
    loadComponent: () =>
      import('./accessibility-page/accessibility-page').then((m) => m.AccessibilityPage),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./privacy-page/privacy-page').then((m) => m.PrivacyPage),
  },
  {
    path: 'terms',
    loadComponent: () => import('./terms-page/terms-page').then((m) => m.TermsPage),
  },
  /**
   * Empty path must exist so `app.routes.server.ts` `{ path: '' }` prerender matches `provideRouter`.
   * `HomeRouteShell` is an empty outlet placeholder — bootstrapped `App` renders the homepage UI.
   */
  { path: '', component: HomeRouteShell, pathMatch: 'full' },
  {
    path: '**',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFoundComponent),
  },
];
