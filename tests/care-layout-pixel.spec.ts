import { devices } from '@playwright/test';
import { expect, setTinyBaseRow, test } from './fixtures/test';

// The phones AdaMeter is mostly used on.
for (const name of ['Pixel 7a', 'Pixel 8a'] as const) {
	test.describe(name, () => {
		const { deviceScaleFactor, hasTouch, isMobile, userAgent, viewport } =
			devices[name];
		test.use({ deviceScaleFactor, hasTouch, isMobile, userAgent, viewport });

		test.beforeEach(async ({ page }) => {
			await page.addInitScript(() => {
				localStorage.setItem('adameter-care-layout', 'true');
				localStorage.setItem('preferredLanguage', 'de-DE');
			});
			await setTinyBaseRow(page, 'profiles', 'mika', {
				color: 'bg-green-500',
				dob: '2021-09-04',
				name: 'Mika',
				sex: 'boy',
				trackDiapers: true,
				trackFeeding: false,
			});
		});

		test('the diaper dialog fits the screen and switches child in place', async ({
			page,
		}) => {
			// What is left below the address bar of Chrome, with room to spare.
			await page.setViewportSize({ height: 680, width: viewport.width });
			await page.goto('/diaper');
			await page.getByTestId('quick-urine-button').tap();
			const dialog = page.getByRole('dialog');
			const fields = dialog.getByTestId('care-dialog-fields');
			await expect(
				dialog.getByRole('radio', { name: 'E2E Baby' }),
			).toBeChecked();
			for (const element of [dialog, fields]) {
				expect(
					await element.evaluate(
						({ clientHeight, scrollHeight }) => scrollHeight - clientHeight,
					),
				).toBe(0);
			}

			const before = await dialog.boundingBox();
			await dialog.getByRole('radio', { name: 'Mika' }).tap();
			await expect(dialog.getByRole('radio', { name: 'Mika' })).toBeChecked();
			await expect(dialog.getByTestId('save-button')).toHaveText(
				'Für Mika speichern',
			);
			expect(await dialog.boundingBox()).toEqual(before);
		});

		test('keeps the child and Save in view while the keyboard is open', async ({
			page,
		}) => {
			await page.goto('/diaper');
			await expect(page.locator('meta[name=viewport]').last()).toHaveAttribute(
				'content',
				/interactive-widget=resizes-content/,
			);
			await page.getByTestId('quick-stool-button').tap();
			const dialog = page.getByRole('dialog');
			await page.setViewportSize({ height: 420, width: viewport.width });
			await dialog.getByLabel('Notizen').fill('Rötung');
			await expect(dialog.getByTestId('save-button')).toBeInViewport({
				ratio: 1,
			});
			await expect(dialog.getByText('Mika', { exact: true })).toBeInViewport();
			await dialog.getByTestId('save-button').tap();
			await expect(dialog).toHaveCount(0);
			await expect(page.getByText('Rötung')).toBeVisible();
		});

		test('nothing is wider than the screen', async ({ page }) => {
			for (const path of [
				'/feeding',
				'/diaper',
				'/statistics',
				'/settings/diapers',
			]) {
				await page.goto(path);
				await expect(page.getByRole('heading').first()).toBeVisible();
				expect(
					await page.evaluate(
						() => document.documentElement.scrollWidth - window.innerWidth,
					),
				).toBe(0);
			}
		});
	});
}
