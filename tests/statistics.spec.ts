import { subDays } from 'date-fns';
import { expect, test } from './fixtures/test';
import { seedDiaperChange } from './helpers/diaper';
import { addManualFeedingEntry, addTimerFeedingEntry } from './helpers/feeding';

test.describe('Statistics Page', () => {
	test('should show no data message when app is empty', async ({ page }) => {
		await page.goto('/statistics');
		await expect(page.getByTestId('no-data-message')).toBeVisible();
		await expect(
			page.getByText('No feeding data available for the selected time range.'),
		).toBeVisible();
	});

	test('should show statistics after adding data', async ({ page }) => {
		await addTimerFeedingEntry(page, 'left');

		await page.goto('/diaper');
		await page.getByTestId('quick-urine-button').click();
		await page.getByRole('button', { name: 'Save' }).click();

		await page.goto('/statistics');

		await expect(async () => {
			await expect(page.getByTestId('no-data-message')).not.toBeVisible();

			const statsCards = page.getByTestId('stats-card');
			await expect(statsCards).not.toHaveCount(0);

			await expect(page.getByText('Total Feedings')).toBeVisible();
			await expect(page.getByText('Feedings Per Day')).toBeVisible();

			await expect(page.getByText('Average Feeding Duration')).toBeVisible();
		}).toPass({ timeout: 15_000 });

		await page.getByRole('tab', { name: 'Diapers' }).click();
		await expect(page.getByText('Total Changes')).toBeVisible();

		// The open tab survives a reload.
		await page.reload();
		await expect(page.getByText('Total Changes')).toBeVisible();
	});

	test('should show feeding statistics correctly', async ({ page }) => {
		await addManualFeedingEntry(page, { breast: 'left', minutes: 10 });
		await addManualFeedingEntry(page, { breast: 'right', minutes: 15 });

		await page.goto('/statistics');

		await expect(async () => {
			await expect(page.getByText('Average Feeding Duration')).toBeVisible();
			await expect(page.getByText('Total Feeding Duration')).toBeVisible();
			await expect(page.getByText('Time Between Feedings')).toBeVisible();
		}).toPass({ timeout: 15_000 });
	});

	test('should show diaper statistics correctly and not crash', async ({
		page,
	}) => {
		// 1. Add a diaper change
		await page.goto('/diaper');
		await page.getByTestId('quick-urine-button').click();
		await page.getByRole('button', { name: 'Save' }).click();

		// 2. Check statistics
		await page.goto('/statistics?tab=diapers');

		await expect(async () => {
			// Verify specific diaper metrics
			await expect(page.getByText('Total Changes')).toBeVisible();
			await expect(page.getByText('Avg Changes / Day')).toBeVisible();
		}).toPass({ timeout: 15_000 });
	});

	test('should filter data by time range', async ({ page }) => {
		await page.goto('/');
		for (const days of [1, 60]) {
			await seedDiaperChange(page, {
				containsStool: false,
				containsUrine: true,
				timestamp: subDays(new Date(), days).toISOString(),
			});
		}

		await page.goto('/statistics?tab=diapers');
		const total = page.locator(
			'[data-testid="stats-card"]:has-text("Total Changes") .text-2xl',
		);
		await expect(total).toHaveText('1');

		await page.getByRole('combobox').click();
		await page.getByRole('option', { name: 'All Data' }).click();

		await expect(total).toHaveText('2');
	});
});
