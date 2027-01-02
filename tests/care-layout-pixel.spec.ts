import type { MergeableStore } from 'tinybase';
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
				color: 'bg-yellow-500',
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
			await expect(
				page.getByRole('button', { name: 'E2E Baby' }),
			).toBeVisible();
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
			await expect(
				page.getByRole('button', { name: 'E2E Baby' }),
			).toBeVisible();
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

		test('keeps yellow profiles yellow and positions both emojis inside the tile', async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme: 'dark' });
			await setTinyBaseRow(page, 'diaperChanges', 'mixed', {
				containsStool: false,
				containsUrine: true,
				pottyStool: true,
				timestamp: new Date().toISOString(),
			});
			await setTinyBaseRow(page, 'diaperChanges', 'potty-only', {
				containsStool: false,
				containsUrine: false,
				pottyStool: true,
				pottyUrine: true,
				timestamp: new Date().toISOString(),
			});
			await page.goto('/diaper');
			const rows = page.getByTestId('diaper-history-entry');
			const entry = rows.filter({ hasText: 'Windel: Urin' });
			const potty = rows.filter({ hasText: 'Töpfchen: Urin & Stuhl' });
			await expect(
				potty.getByText('Urin & Stuhl', { exact: true }),
			).toBeVisible();
			await expect(potty.getByText('Töpfchen: Urin & Stuhl')).toHaveCSS(
				'position',
				'absolute',
			);
			await expect(entry.getByText('Windel: Urin')).toBeVisible();
			await expect(entry.getByText('Töpfchen: Stuhl')).toBeVisible();
			const tile = entry.getByText('💧', { exact: true });
			expect(
				await tile.evaluate((urine) => {
					const stool = urine.nextElementSibling!.getBoundingClientRect();
					const drop = urine.getBoundingClientRect();
					const bounds = urine.parentElement!.getBoundingClientRect();
					return (
						drop.left > bounds.left &&
						drop.top > bounds.top &&
						drop.right < stool.left &&
						drop.bottom < stool.top &&
						stool.right < bounds.right &&
						stool.bottom < bounds.bottom
					);
				}),
			).toBe(true);

			await page.getByRole('button', { name: 'E2E Baby' }).tap();
			await page.getByRole('menuitemradio', { name: 'Mika' }).tap();
			await expect(page.locator('html')).toHaveClass(/\bdark\b/);
			const header = page.locator('header').filter({
				has: page.getByTestId('care-last-entries'),
			});
			const colorDifference = await header.evaluate((element) => {
				const probe = document.createElement('span');
				probe.style.backgroundColor = 'var(--color-yellow-500)';
				element.append(probe);
				const paletteYellow = getComputedStyle(probe).backgroundColor;
				probe.remove();
				// Chromium can serialize equivalent CSS colors into different spaces.
				const context = document.createElement('canvas').getContext('2d')!;
				const rgb = (color: string) => {
					context.fillStyle = color;
					context.fillRect(0, 0, 1, 1);
					return context.getImageData(0, 0, 1, 1).data;
				};
				const expected = rgb(paletteYellow);
				return Math.max(
					...Array.from(
						rgb(getComputedStyle(element).backgroundColor),
						(value, index) => Math.abs(value - expected[index]!),
					),
				);
			});
			expect(colorDifference).toBeLessThanOrEqual(2);
		});

		test('prioritizes live feeds and links to the right child even with five running bottles', async ({
			page,
		}) => {
			await page.goto('/diaper');
			await page.getByRole('button', { name: 'E2E Baby' }).tap();
			await page.getByRole('menuitemradio', { name: 'Mika' }).tap();
			await expect(page.getByRole('menu')).toBeHidden();
			const lastEntries = page.getByTestId('care-last-entries');
			await expect(lastEntries.getByText('Windeln heute')).toBeInViewport();
			const idleCard = await lastEntries
				.locator(':scope > *')
				.last()
				.evaluate((element) => {
					const { backgroundColor, borderRadius, width } =
						getComputedStyle(element);
					return { backgroundColor, borderRadius, width };
				});

			await page.evaluate(() => {
				const { tinybaseStore: store } = window as unknown as {
					tinybaseStore: MergeableStore;
				};
				store.transaction(() => {
					for (const [index, name] of [
						'Ari',
						'Bo',
						'Cleo',
						'Dani',
						'Elli',
					].entries()) {
						const id = `activity-${index}`;
						store.setRow('profiles', id, {
							color: index === 0 ? 'bg-blue-500' : 'bg-yellow-500',
							name,
							trackFeeding: true,
						});
						store.setRow('activeSessions', `feeding:${id}`, {
							contents: 'formula',
							profileId: id,
							sessionId: `live-${index}`,
							startTime: new Date(Date.now() - 180_000).toISOString(),
							type: 'bottle',
						});
					}
				});
			});
			const activity = page.getByTestId('care-activity');
			await expect(lastEntries).toHaveCount(0);
			const timers = activity.getByRole('link');
			await expect(timers).toHaveCount(5);
			expect(
				await timers.first().evaluate((element) => {
					const { backgroundColor, borderRadius, width } =
						getComputedStyle(element);
					return { backgroundColor, borderRadius, width };
				}),
			).toEqual(idleCard);
			const dots = activity.locator('a span[style*="--child"]');
			const [blue, yellow] = await dots.evaluateAll((elements) =>
				elements.slice(0, 2).map((element) => {
					const { backgroundColor, borderTopStyle, boxShadow } =
						getComputedStyle(element);
					return { backgroundColor, borderTopStyle, boxShadow };
				}),
			);
			expect(blue?.backgroundColor).not.toBe(yellow?.backgroundColor);
			expect(yellow?.borderTopStyle).toBe('solid');
			expect(yellow?.boxShadow).not.toBe('none');
			expect((await timers.first().boundingBox())!.width).toBeLessThan(
				(await activity.boundingBox())!.width / 2,
			);
			await expect(activity.getByText('Windeln heute')).not.toBeInViewport();
			await page.setViewportSize({ height: 680, width: 320 });
			await page.evaluate(
				() => (document.documentElement.style.fontSize = '130%'),
			);
			await activity.evaluate(
				(shelf) => (shelf.scrollLeft = shelf.scrollWidth),
			);
			await expect(activity.getByText('Windeln heute')).toBeInViewport();
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth - window.innerWidth,
				),
			).toBe(0);
			await activity.getByRole('link', { name: /Elli/ }).tap();
			await expect(page).toHaveURL(/\/feeding$/);
			await expect(page.getByRole('button', { name: 'Elli' })).toBeVisible();
			await expect(page.getByTestId('feeding-timer')).toBeVisible();
			await expect(activity.getByRole('link').first()).toHaveAccessibleName(
				/Elli/,
			);
		});

		test('the Next badge sticks out above the recommended breast', async ({
			page,
		}) => {
			await page.goto('/feeding');
			const left = page.getByRole('button', { name: 'Linke Brust Nächste' });
			const badge = left.getByText('Nächste', { exact: true });
			await expect(badge).toBeInViewport({ ratio: 1 });
			await expect(
				page.getByRole('button', { exact: true, name: 'Rechte Brust' }),
			).toBeVisible();
			const buttonBounds = (await left.boundingBox())!;
			const badgeBounds = (await badge.boundingBox())!;
			expect(badgeBounds.y).toBeLessThan(buttonBounds.y);
			expect(badgeBounds.y + badgeBounds.height).toBeGreaterThan(
				buttonBounds.y,
			);
			expect(badgeBounds.x).toBeGreaterThan(
				buttonBounds.x + buttonBounds.width / 2,
			);
		});

		test('puts the bottle timer below the two pumping timers', async ({
			page,
		}) => {
			await page.goto('/feeding');
			const menu = page.getByTestId('care-navigation');
			await expect(menu).toBeVisible();
			await expect(page.getByTestId('start-pump-left')).toHaveCount(0);
			await menu.getByRole('link', { name: 'Abpumpen' }).tap();
			await page.getByTestId('start-pump-left').tap();
			await page.getByTestId('start-pump-right').tap();
			await menu.getByRole('link', { name: 'Füttern' }).tap();
			await expect(page).toHaveURL(/\/feeding$/);
			const activity = page.getByTestId('care-activity');
			const lead = activity.getByRole('link').first();
			await expect(lead).toHaveAccessibleName(/Abpumpen/);
			await page.getByRole('button', { exact: true, name: 'Fläschchen' }).tap();
			await expect(lead).toHaveAccessibleName(/E2E Baby.*Fläschchen/);
			await expect(lead).toBeInViewport({ ratio: 0.95 });
			const left = (await page.getByTestId('pump-timer-left').boundingBox())!;
			const right = (await page.getByTestId('pump-timer-right').boundingBox())!;
			const bottle = (await page.getByTestId('feeding-timer').boundingBox())!;
			expect(left.x).toBeLessThan(right.x);
			expect(left.y).toBeCloseTo(right.y);
			expect(bottle.y).toBeGreaterThan(left.y + left.height);

			await page.setViewportSize({ height: 680, width: 320 });
			await page.evaluate(
				() => (document.documentElement.style.fontSize = '130%'),
			);
			const largeLeft = (await page
				.getByTestId('pump-timer-left')
				.boundingBox())!;
			const largeRight = (await page
				.getByTestId('pump-timer-right')
				.boundingBox())!;
			expect(largeRight.y).toBeGreaterThan(largeLeft.y + largeLeft.height);
			expect(largeLeft.x).toBeCloseTo(largeRight.x);
		});

		test('changes the child on a measurement without leaving the draft', async ({
			page,
		}) => {
			await page.goto('/growth');
			await expect(
				page.getByRole('button', { name: 'E2E Baby' }),
			).toBeVisible();
			await page.getByTestId('growth-button').tap();
			const dialog = page.getByRole('dialog');
			await expect(
				dialog.getByRole('radio', { name: 'E2E Baby' }),
			).toBeChecked();
			await dialog.locator('#height').fill('63');
			await dialog.getByRole('radio', { name: 'Mika' }).tap();
			await expect(dialog.locator('#height')).toHaveValue('63');
			const save = dialog.getByTestId('save-button');
			await expect(save).toHaveText('Für Mika speichern');
			await save.tap();
			await expect(dialog).toHaveCount(0);
			await expect(
				page.getByRole('button', { name: 'E2E Baby' }),
			).toBeVisible();
			await expect(page.getByTestId('growth-history-entry')).toHaveCount(0);
			await page.getByRole('button', { name: 'E2E Baby' }).tap();
			await page.getByRole('menuitemradio', { name: 'Mika' }).tap();
			await expect(page.getByTestId('growth-history-entry')).toContainText(
				'63',
			);
		});

		test('nothing is wider than the screen', async ({ page }) => {
			for (const path of [
				'/feeding',
				'/feeding?view=pumping',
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
