import { expect, test } from './fixtures/test';
import { seedFeedingEntry } from './helpers/feeding';

test.use({ timezoneId: 'America/Los_Angeles' });

test('compares completed days by default and includes today when chosen explicitly', async ({
	page,
}) => {
	await page.clock.install({ time: new Date('2025-01-15T20:00:00Z') });

	for (const startTime of [
		'2025-01-15T08:00:00Z', // Local midnight today
		'2025-01-14T18:00:00Z', // Yesterday
		'2025-01-06T18:00:00Z', // Comparison period
		'2025-01-05T18:00:00Z',
	]) {
		await seedFeedingEntry(page, {
			breast: 'right',
			durationMinutes: 10,
			startTime,
		});
	}

	await page.goto('/statistics');

	const totalFeedingsCard = page
		.getByTestId('stats-card')
		.filter({ hasText: 'Total Feedings' });
	await expect(totalFeedingsCard.locator('.text-2xl')).toHaveText('1');
	await expect(totalFeedingsCard.getByText('↓50%').first()).toBeVisible();
	await expect(page.getByText(/Comparing to:/)).toBeVisible();

	await page.getByRole('combobox').click();
	await page.getByRole('option', { name: 'Custom Range' }).click();
	await page.getByLabel('From', { exact: true }).fill('2025-01-01');
	await page.getByLabel('To', { exact: true }).fill('2025-01-15');

	await expect(totalFeedingsCard.locator('.text-2xl')).toHaveText('4');
	await expect(totalFeedingsCard.getByText('↓50%').first()).not.toBeVisible();
});
