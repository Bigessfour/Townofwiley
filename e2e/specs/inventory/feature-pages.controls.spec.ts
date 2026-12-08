import { expect } from '@playwright/test';

import { test } from '../../fixtures/town-pages.fixture';
import { inventoryStep } from '../../support/inventory-step';

test.describe('services page inventory controls', () => {
  test('[services.payment-panel-toggle] pay bill card opens the pay bill page', async ({
    homePage,
    servicesPage,
  }) => {
    await servicesPage.goto();

    await inventoryStep('Open pay bill from resident services', async () => {
      await homePage.selectResidentServicePanel('payment');
    });

    await expect(homePage.page).toHaveURL(/\/pay-bill$/);
  });

  test('[services.issue-report-panel] issue report panel toggles on', async ({
    homePage,
    servicesPage,
  }) => {
    await servicesPage.goto();

    await inventoryStep('Select issue report panel', async () => {
      await homePage.selectResidentServicePanel('issue');
    });

    await expect(homePage.residentServiceIssuePanel).toBeVisible();
  });
});

test.describe('records redirect inventory controls', () => {
  test('[records.redirect-meetings-documents] /records redirects to meetings documents', async ({
    recordsPage,
  }) => {
    await recordsPage.goto();

    await inventoryStep('Verify /records redirect lands on meetings documents', async () => {
      await expect(recordsPage.page).toHaveURL(/\/meetings$/);
      await expect(recordsPage.page.getByTestId('meeting-documents-archive')).toBeVisible();
    });
  });
});

test.describe('businesses page inventory controls', () => {
  test('[businesses.directory-search] business directory search filters cards', async ({
    homePage,
    businessesPage,
  }) => {
    await businessesPage.goto();

    await inventoryStep('Search business directory', async () => {
      await homePage.searchBusinessDirectory('Tempel Grain');
    });

    await expect(businessesPage.directoryCards.filter({ hasText: 'Tempel Grain' })).toHaveCount(1);
  });
});

test.describe('news page inventory controls', () => {
  test('[news.read-article-link] read article links are available', async ({ newsPage }) => {
    await newsPage.goto();

    await inventoryStep('Verify read article links', async () => {
      await expect(newsPage.readArticleLinks.first()).toBeAttached();
    });
  });
});

test.describe('notices page inventory controls', () => {
  test('[notices.cards-visible] notice cards render on the news hub', async ({ noticesPage }) => {
    await noticesPage.goto();

    await inventoryStep('Verify notice cards after /notices → /news redirect', async () => {
      await expect(noticesPage.page).toHaveURL(/\/news/);
      await expect(noticesPage.noticeCards.first()).toBeVisible({ timeout: 20_000 });
    });
  });
});
