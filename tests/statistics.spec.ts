import { format, subDays } from 'date-fns';
import { expect, test } from './fixtures/test';
import { addManualFeedingEntry } from './helpers/feeding';

function yesterdayDate() {
	return format(subDays(new Date(), 1), 'yyyy-MM-dd');
}

test.describe('Statistics Page', () => {
	test('should show no data message when app is empty', async ({ page }) => {
		await page.goto('/statistics');
		await expect(page.getByTestId('no-data-message')).toBeVisible();
		await expect(
			page.getByText('No data available for the selected time range.'),
		).toBeVisible();
	});

	test('should show statistics after adding data', async ({ page }) => {
		await addManualFeedingEntry(page, {
			breast: 'left',
			date: yesterdayDate(),
		});

		await page.goto('/diaper');
		await page.getByTestId('quick-urine-button').click();
		await page.getByLabel('Date', { exact: true }).fill(yesterdayDate());
		await page.getByRole('button', { name: 'Save' }).click();

		await page.goto('/statistics');

		await expect(async () => {
			await expect(page.getByTestId('no-data-message')).not.toBeVisible();

			await expect(
				page.getByRole('heading', { exact: true, name: 'Feeding' }),
			).toBeVisible();
			await expect(
				page.getByRole('heading', { exact: true, name: 'Diaper & Potty' }),
			).toBeVisible();

			const statsCards = page.getByTestId('stats-card');
			await expect(statsCards).not.toHaveCount(0);

			await expect(page.getByText('Total Feedings')).toBeVisible();
			await expect(page.getByText('Feedings Per Day')).toBeVisible();

			await expect(page.getByText('Average Feeding Duration')).toBeVisible();
		}).toPass({ timeout: 15_000 });
	});

	test('should show feeding statistics correctly', async ({ page }) => {
		await addManualFeedingEntry(page, {
			breast: 'left',
			date: yesterdayDate(),
			minutes: 10,
		});
		await addManualFeedingEntry(page, {
			breast: 'right',
			date: yesterdayDate(),
			minutes: 15,
		});

		await page.goto('/statistics');

		await expect(async () => {
			await expect(
				page.getByRole('heading', { exact: true, name: 'Feeding' }),
			).toBeVisible();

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
		await page.getByLabel('Date', { exact: true }).fill(yesterdayDate());
		await page.getByRole('button', { name: 'Save' }).click();

		// 2. Check statistics
		await page.goto('/statistics');

		await expect(async () => {
			await expect(
				page.getByRole('heading', { exact: true, name: 'Diaper & Potty' }),
			).toBeVisible();

			// Verify specific diaper metrics
			await expect(page.getByText('Total Changes')).toBeVisible();
			await expect(page.getByText('Avg Changes / Day')).toBeVisible();
		}).toPass({ timeout: 15_000 });
	});

	test('leaves today out of preset ranges but shows it in All Data', async ({
		page,
	}) => {
		await page.goto('/diaper');
		await page.getByTestId('quick-urine-button').click();
		await page.getByRole('button', { name: 'Save' }).click();

		await page.goto('/statistics');
		await expect(page.getByText('Today not included')).toBeVisible();
		await expect(page.getByTestId('no-data-message')).toBeVisible();

		await page.getByRole('combobox').click();
		await page.getByRole('option', { name: 'All Data' }).click();
		await expect(page.getByText('Today not included')).not.toBeVisible();
		await expect(page.getByText('Total Changes')).toBeVisible();

		await expect(
			page.getByRole('heading', { exact: true, name: 'Diaper & Potty' }),
		).toBeVisible();
	});
});
