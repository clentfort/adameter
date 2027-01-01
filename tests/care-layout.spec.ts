import { expect, setTinyBaseRow, test } from './fixtures/test';
import { PRODUCTION_BASE_URL } from './helpers/servers';

// Deliberately narrower than most contemporary phones.
test.use({ viewport: { height: 680, width: 320 } });

const preview = 'New layout preview';
const nav = ['Feeding', 'Diaper', 'Growth', 'Events', 'Statistics'];

test('keeps destinations still across children and lets this device switch back', async ({
	page,
}) => {
	await setTinyBaseRow(page, 'profiles', 'older-child', {
		color: 'bg-green-500',
		dob: '2021-09-04',
		name: 'Mika',
		sex: 'boy',
		trackDiapers: true,
		trackFeeding: false,
	});
	await page.goto('/settings/appearance');
	await expect(page.getByRole('switch', { name: preview })).not.toBeChecked();
	await page.getByRole('switch', { name: preview }).click();
	await expect(page.getByRole('switch', { name: preview })).toBeChecked();

	await page.goto('/feeding');
	const menu = page.getByTestId('care-navigation');
	await expect(menu).toBeVisible();
	// Include the current route as a link and keep its place when it is off.
	await expect(menu.getByRole('link')).toHaveCount(nav.length);
	for (const [index, title] of nav.entries()) {
		await expect(
			menu.getByRole('link', { exact: true, name: title }),
		).toBeVisible();
		await expect(menu.getByRole('link').nth(index)).toContainText(title);
	}
	await expect(page.getByTestId('care-last-entries')).toContainText(
		'Last Feeding',
	);
	await page.getByRole('button', { name: 'E2E Baby' }).click();
	await page.getByRole('menuitemradio', { name: 'Mika' }).click();
	await expect(page.getByRole('button', { name: 'Mika' })).toBeVisible();
	await expect(page).toHaveURL(/\/feeding$/);
	await expect(
		menu.getByRole('link', { exact: true, name: 'Feeding' }),
	).toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('care-last-entries')).not.toContainText(
		'Last Feeding',
	);
	await expect(page.getByTestId('care-last-entries')).toContainText(
		'Last Diaper Change',
	);

	await page.reload();
	await expect(page.getByRole('button', { name: 'Mika' })).toBeVisible();
	await expect(page).toHaveURL(/\/feeding$/);

	await menu.getByRole('link', { exact: true, name: 'Diaper' }).click();
	await expect(page).toHaveURL(/\/diaper$/);
	await page.getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByTestId('settings-statistics-details')).toHaveAttribute(
		'href',
		'/statistics?view=details',
	);
	await page.getByTestId('settings-appearance').click();
	await expect(page.getByRole('switch', { name: preview })).toBeChecked();
	await page.getByRole('switch', { name: preview }).click();
	await page.goto('/diaper');
	await expect(page.getByTestId('quick-urine-button')).toBeVisible();
	await expect(menu).toHaveCount(0);
});

test('loads preview scripts only after opt-in and keeps the uncached classic route usable offline', async ({
	context,
	page,
}) => {
	const scripts = new Map<string, Promise<string>>();
	context.on('response', (response) => {
		const url = new URL(response.url());
		if (
			url.pathname.startsWith('/_next/static/') &&
			url.pathname.endsWith('.js') &&
			response.ok()
		) {
			scripts.set(
				url.pathname,
				response.text().catch(() => ''),
			);
		}
	});
	async function downloadedScripts() {
		return (await Promise.all(scripts.values())).join('\n');
	}

	await page.goto(`${PRODUCTION_BASE_URL}/statistics?view=costs`);
	await expect(page.getByTestId('no-data-message')).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
		.toBe(true);
	await page.goto(`${PRODUCTION_BASE_URL}/settings/diapers`);
	await expect(page.getByTestId('back-button')).toBeVisible();

	const previewCode =
		/care-navigation|usage-cost-heading|diaper-settings-purchases/;
	expect(await downloadedScripts()).not.toMatch(previewCode);
	const cachedPreview = await page.evaluate(async () => {
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			for (const request of await cache.keys()) {
				if (!new URL(request.url).pathname.endsWith('.js')) continue;
				const text = await (await cache.match(request))?.text();
				if (
					text &&
					/care-navigation|usage-cost-heading|diaper-settings-purchases/.test(
						text,
					)
				)
					return true;
			}
		}
		return false;
	});
	expect(cachedPreview).toBe(false);

	await page.goto(`${PRODUCTION_BASE_URL}/settings/appearance`);
	await page.getByRole('switch', { name: preview }).click();
	await expect(page.getByRole('switch', { name: preview })).toBeChecked();
	await page.goto(`${PRODUCTION_BASE_URL}/diaper`);
	await expect(page.getByTestId('care-navigation')).toBeVisible();
	await expect
		.poll(async () => (await downloadedScripts()).includes('care-navigation'))
		.toBe(true);

	// Opted-in header has been visited, but preview statistics has not.
	await context.setOffline(true);
	await page.goto(`${PRODUCTION_BASE_URL}/statistics?view=costs`);
	await expect(page.getByTestId('no-data-message')).toBeVisible();
	await expect(page.getByTestId('care-navigation')).toBeVisible();
	await context.setOffline(false);

	await page.reload();
	await expect(
		page.getByRole('heading', { name: 'Household diaper costs' }),
	).toBeVisible();
	await page.goto(`${PRODUCTION_BASE_URL}/settings/diapers`);
	await expect(
		page.getByRole('heading', { name: 'Diaper supplies' }),
	).toBeVisible();
	const enabledScript = await downloadedScripts();
	expect(enabledScript).toContain('usage-cost-heading');
	expect(enabledScript).toContain('diaper-settings-purchases');
});
