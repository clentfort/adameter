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

	test('should pump one side while feeding from the other', async ({
		page,
	}) => {
		await page.getByTestId('start-pump-left').click();
		await expect(page.getByTestId('pump-timer-left')).toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Left Breast' }),
		).toBeHidden();

		await page.getByRole('button', { name: 'Right Breast' }).click();
		await expect(page.getByTestId('feeding-timer')).toBeVisible();

		await page.getByRole('button', { name: 'End Pumping' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByTestId('pump-amount').fill('2');
		await dialog.getByRole('button', { name: 'Save' }).click();

		const entry = page.getByTestId('pumping-history-entry');
		await expect(entry.getByText('2 fl oz')).toBeVisible();
		await expect(page.getByTestId('feeding-timer')).toBeVisible();
	});

	test('should add a past pumping session from the history', async ({
		page,
	}) => {
		await page.getByRole('button', { name: 'Add Entry' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByTestId('add-pumping-tab').click();
		await dialog.getByTestId('pump-left-radio').click({ force: true });
		await dialog.getByLabel('Duration (minutes)').fill('20', { force: true });
		await dialog.getByTestId('pump-amount').fill('3');
		await dialog.getByRole('button', { name: 'Save' }).click();

		const entry = page.getByTestId('pumping-history-entry');
		await expect(entry.getByText('3 fl oz')).toBeVisible();
		await expect(entry.getByText('20 min')).toBeVisible();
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
