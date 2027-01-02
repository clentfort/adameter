import { expect, test } from '@playwright/test';

// Exercise creation, profile filtering, and deletion with the real store.
test('siblings can record and clear the same tooth independently', async ({
	page,
}) => {
	async function saveProfile(name: string) {
		await page.getByLabel('Name').fill(name);
		await page.getByLabel('Date of Birth').fill('2024-01-01');
		await page.getByLabel('Sex').click();
		await page.getByRole('option', { name: 'Girl' }).click();
		await page.getByRole('button', { name: 'Save Profile' }).click();
	}

	async function switchChild(name: string) {
		await page.getByLabel('Switch Child', { exact: true }).click();
		await page.getByRole('menuitem', { name }).click();
	}

	async function openTooth() {
		await page.getByTestId('tooth-button').click();
		await page.getByRole('button', { exact: true, name: '71' }).click();
	}

	async function recordTooth(date: string, notes: string) {
		await openTooth();
		await page.getByLabel('Eruption Date').fill(date);
		await page.getByLabel('Notes').fill(notes);
		await page.getByTestId('save-button').click();
		await expect(
			page.getByRole('dialog', { name: /Edit Teething/ }),
		).not.toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByText(notes)).toBeVisible();
	}

	await page.goto('/');
	await expect(page.getByText('Welcome to AdaMeter!')).toBeVisible();
	await saveProfile('Robin');
	await expect(page.getByText('Welcome to AdaMeter!')).not.toBeVisible();
	await page.goto('/settings/children');
	await page.getByRole('button', { name: 'Add Child' }).click();
	await saveProfile('Sasha');
	await expect(page.getByText('Sasha')).toBeVisible();
	await page.goto('/growth');

	await switchChild('Robin');
	await recordTooth('2024-07-01', 'Noticed at breakfast');
	await switchChild('Sasha');
	await recordTooth('2024-09-01', 'Noticed after lunch');
	await switchChild('Robin');
	await expect(page.getByText('Noticed at breakfast')).toBeVisible();
	await expect(page.getByText('Noticed after lunch')).toHaveCount(0);

	await openTooth();
	await expect(page.getByLabel('Eruption Date')).toHaveValue('2024-07-01');
	await page.getByRole('button', { name: 'Clear' }).click();
	await page.keyboard.press('Escape');
	await expect(page.getByText('Noticed at breakfast')).toHaveCount(0);
	await switchChild('Sasha');
	await expect(page.getByText('Noticed after lunch')).toBeVisible();
});
