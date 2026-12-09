import { expect, test } from './fixtures/test';
import { addManualFeedingEntry } from './helpers/feeding';

test.describe('Feeding Page', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/feeding');
	});

	test('should start and end a feeding session using the timer', async ({
		page,
	}) => {
		// Start feeding on left breast
		await page.getByRole('button', { name: 'Left Breast' }).click();

		// Verify timer is visible
		await expect(
			page.getByRole('button', { name: 'End Feeding' }),
		).toBeVisible();
		await expect(page.getByTestId('feeding-timer')).toBeVisible();

		// End feeding
		await page.getByRole('button', { name: 'End Feeding' }).click();

		// Verify it appears in history
		await expect(
			page.getByTestId('feeding-history-entry').getByText('Left Breast', {
				exact: true,
			}),
		).toBeVisible();
	});

	test('should time a bottle and add its contents when done', async ({
		page,
	}) => {
		await page.getByRole('button', { name: 'Bottle' }).click();
		await expect(page.getByTestId('feeding-timer')).toBeVisible();

		await page.getByRole('button', { name: 'End Feeding' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('radio', { name: 'Formula' }).click();
		await dialog.getByRole('button', { name: 'Save' }).click();

		const entry = page.getByTestId('feeding-history-entry');
		await expect(entry.getByText('Bottle', { exact: true })).toBeVisible();
		await expect(entry.getByText('Formula')).toBeVisible();
	});

	test('should time pumping and add the amounts when done', async ({
		page,
	}) => {
		await page.getByTestId('start-pump-button').click();
		await page.getByTestId('pump-both-button').click();
		await expect(page.getByTestId('pump-timer')).toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Left Breast' }),
		).toBeHidden();

		await page.getByRole('button', { name: 'End Pumping' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByTestId('pump-amount-left').fill('2');
		await dialog.getByTestId('pump-amount-right').fill('3');
		await dialog.getByRole('button', { name: 'Save' }).click();

		const entry = page.getByTestId('pumping-history-entry');
		await expect(entry.getByText('Both sides')).toBeVisible();
		await expect(entry.getByText('2 fl oz')).toBeVisible();
		await expect(entry.getByText('3 fl oz')).toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Left Breast' }),
		).toBeVisible();
	});

	test('should manually add a feeding entry', async ({ page }) => {
		await addManualFeedingEntry(page, { breast: 'right', minutes: 15 });

		// Verify in history
		await expect(
			page.getByTestId('feeding-history-entry').getByText('Right Breast', {
				exact: true,
			}),
		).toBeVisible();
		await expect(
			page
				.getByTestId('feeding-history-entry')
				.getByText('15 min', { exact: true }),
		).toBeVisible();
	});

	test('should edit a feeding entry', async ({ page }) => {
		await addManualFeedingEntry(page, { minutes: 10 });

		await expect(page.getByText('10 min', { exact: true })).toBeVisible();

		await page.getByTestId('history-entry-actions').first().click();
		await page.getByRole('menuitem', { name: 'Edit' }).click();

		await page.getByLabel('minutes').fill('20', { force: true });
		await page.getByRole('button', { name: 'Save' }).click({ force: true });

		await expect(page.getByText('20 min', { exact: true })).toBeVisible();
		await expect(page.getByText('10 min', { exact: true })).not.toBeVisible();
	});

	test('should delete a feeding entry', async ({ page }) => {
		await addManualFeedingEntry(page, { minutes: 5 });

		await expect(page.getByText('5 min', { exact: true })).toBeVisible();

		await page.getByTestId('history-entry-actions').first().click();
		await page.getByRole('menuitem', { name: 'Delete' }).click();

		await page
			.getByRole('alertdialog')
			.getByRole('button', { name: 'Delete' })
			.click({ force: true });

		await expect(page.getByText('5 min', { exact: true })).not.toBeVisible();
	});
});
