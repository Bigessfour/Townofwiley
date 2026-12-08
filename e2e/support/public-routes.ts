import type { Locator, Page } from '@playwright/test';

export interface PublicRouteContract {
  path: string;
  label: string;
  heading: string | RegExp;
  standardShell?: boolean;
  primaryAction?: (page: Page) => Locator;
}

export const publicRouteContracts: PublicRouteContract[] = [
  {
    path: '/',
    label: 'landing page',
    heading: 'Town of Wiley',
    primaryAction: (page) => page.getByRole('link', { name: /Explore resident services/i }),
  },
  {
    path: '/weather',
    label: 'weather page',
    heading: /National Weather Service forecast/i,
    primaryAction: (page) => page.getByRole('button', { name: 'Refresh forecast' }),
  },
  {
    path: '/notices',
    label: 'notices page',
    heading: /Town News and Announcements/i,
    primaryAction: (page) => page.locator('.notice-card').first(),
  },
  {
    path: '/meetings',
    label: 'meetings page',
    heading: /Council meetings & schedules/i,
    primaryAction: (page) => page.locator('#calendar'),
  },
  {
    path: '/community-calendar',
    label: 'community calendar redirect',
    heading: /Council meetings & schedules/i,
    standardShell: true,
    primaryAction: (page) => page.locator('#community'),
  },
  {
    path: '/services',
    label: 'services page',
    heading: /Town services in one place/i,
    primaryAction: (page) => page.getByRole('button', { name: /Pay bill, Utilities/i }),
  },
  {
    path: '/records',
    label: 'records redirect',
    heading: /Contact Town Hall/i,
    primaryAction: (page) => page.getByTestId('contact-town-hall'),
  },
  {
    path: '/documents',
    label: 'documents redirect',
    heading: /Council meetings & schedules/i,
    standardShell: true,
    primaryAction: (page) => page.getByTestId('meeting-documents-archive'),
  },
  {
    path: '/calendar',
    label: 'calendar redirect',
    heading: /Council meetings & schedules/i,
    standardShell: true,
    primaryAction: (page) => page.locator('#calendar'),
  },
  {
    path: '/report',
    label: 'report redirect',
    heading: /Town services in one place/i,
    primaryAction: (page) => page.locator('#issue-report'),
  },
  {
    path: '/businesses',
    label: 'businesses page',
    heading: 'Wiley Community Business Directory',
    primaryAction: (page) => page.getByLabel('Search local businesses'),
  },
  {
    path: '/history',
    label: 'history page',
    heading: 'History & Stories',
    primaryAction: (page) => page.getByTestId('history-document-image'),
  },
  {
    path: '/ordinances',
    label: 'ordinances page',
    heading: 'Municipal code assistant',
    primaryAction: (page) => page.getByTestId('ordinance-question'),
  },
  {
    path: '/pay-bill',
    label: 'pay bill page',
    heading: /Pay Your Utility Bill Online/i,
    primaryAction: (page) =>
      page.getByTestId('pay-bill-portal-cta').or(page.getByTestId('pay-bill-portal-cta-disabled')),
  },
  {
    path: '/news',
    label: 'news page',
    heading: 'Town News and Announcements',
    primaryAction: (page) => page.getByRole('link', { name: 'Read article' }).first(),
  },
  {
    path: '/contact',
    label: 'contact page',
    heading: /Contact Town Hall/i,
    primaryAction: (page) => page.getByTestId('contact-town-hall'),
  },
  {
    path: '/accessibility',
    label: 'accessibility page',
    heading: /Accessible services and inclusive design/i,
    primaryAction: (page) => page.locator('#barrier-report .accessibility-action'),
  },
  {
    path: '/privacy',
    label: 'privacy page',
    heading: 'Weather alert privacy notice',
    primaryAction: (page) => page.getByRole('link', { name: 'Weather alert SMS terms' }),
  },
  {
    path: '/terms',
    label: 'terms page',
    heading: 'Weather alert SMS terms',
    primaryAction: (page) => page.getByRole('link', { name: /Weather alert privacy/i }),
  },
];

export const accessibilityRouteContracts = publicRouteContracts;

/** Narrow set for weekly CI smoke (homepage + high-traffic public pages). */
export const accessibilitySmokeRouteContracts: PublicRouteContract[] = publicRouteContracts.filter(
  (route) => ['/', '/accessibility', '/contact', '/pay-bill', '/weather'].includes(route.path),
);
