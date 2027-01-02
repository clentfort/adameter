import { expect, setTinyBaseRow, test } from './fixtures/test';
import { PRODUCTION_BASE_URL } from './helpers/servers';

// Deliberately narrower than most contemporary phones.
test.use({ viewport: { height: 680, width: 320 } });

const preview = 'New layout preview';
const nav = ['Feeding', 'Pumping', 'Diaper', 'Growth', 'Events', 'Statistics'];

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
		'No feeding yet',
	);
	const position = await menu.boundingBox();
	await page.getByRole('button', { name: 'E2E Baby' }).click();
	await page.getByRole('menuitemradio', { name: 'Mika' }).click();
	await expect(page.getByRole('button', { name: 'Mika' })).toBeVisible();
	await expect(page).toHaveURL(/\/feeding$/);
	expect(await menu.boundingBox()).toEqual(position);
	await expect(
		menu.getByRole('link', { exact: true, name: 'Feeding' }),
	).toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('care-last-entries')).not.toContainText(
		'No feeding yet',
	);
	await expect(page.getByTestId('care-last-entries')).toContainText(
		'No diaper yet',
	);

	await page.reload();
	await expect(page.getByRole('button', { name: 'Mika' })).toBeVisible();
	await expect(page).toHaveURL(/\/feeding$/);
	await expect(page.getByTestId('start-pump-left')).toHaveCount(0);
	await expect(page.getByRole('tablist')).toHaveCount(0);

	const pumping = menu.getByRole('link', { exact: true, name: 'Pumping' });
	await pumping.click();
	await expect(page).toHaveURL(/\/feeding\?view=pumping$/);
	await expect(pumping).toHaveAttribute('aria-current', 'page');
	await expect(
		menu.getByRole('link', { exact: true, name: 'Feeding' }),
	).not.toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('start-pump-left')).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/\/feeding$/);
	await expect(page.getByTestId('start-pump-left')).toHaveCount(0);

	await menu.getByRole('link', { exact: true, name: 'Diaper' }).click();
	await expect(page).toHaveURL(/\/diaper$/);
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByTestId('settings-appearance').click();
	await expect(page.getByRole('switch', { name: preview })).toBeChecked();
	await page.getByRole('switch', { name: preview }).click();
	await page.goto('/diaper');
	await expect(page.getByTestId('quick-urine-button')).toBeVisible();
	await expect(menu).toHaveCount(0);
});

test('keeps statistics jumps below the two-row navigation on narrow screens', async ({
	page,
}) => {
	await page.addInitScript(() =>
		localStorage.setItem('adameter-care-layout', 'true'),
	);
	await page.goto('/statistics');
	const menu = page.getByTestId('care-navigation');
	const jumps = page.getByRole('navigation', { name: 'Statistics sections' });
	await expect(jumps).toBeVisible();
	const menuHeight = (await menu.boundingBox())!.height;
	expect(menuHeight).toBeGreaterThan(100);
	await expect(jumps).toHaveCSS('top', `${Math.ceil(menuHeight)}px`);
	await page.setViewportSize({ height: 680, width: 420 });
	await expect
		.poll(async () => (await menu.boundingBox())!.height)
		.toBeLessThan(80);
	await expect(jumps).toHaveCSS(
		'top',
		`${Math.ceil((await menu.boundingBox())!.height)}px`,
	);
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
	await page.goto(`${PRODUCTION_BASE_URL}/events`);
	await page.getByRole('button', { name: 'Add Entry' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.getByTestId('care-dialog-fields')).toHaveCount(0);
	await page.goto(`${PRODUCTION_BASE_URL}/feeding?view=pumping`);
	await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
	await expect(page.getByTestId('care-navigation')).toHaveCount(0);
	await page.goto(`${PRODUCTION_BASE_URL}/growth`);
	await page.getByTestId('growth-button').click();
	await expect(page.getByTestId('save-button')).toBeVisible();
	await expect(page.getByTestId('care-dialog-fields')).toHaveCount(0);

	const previewCode =
		/care-navigation|care-statistics|care-dialog-fields|diaper-lookalike/;
	expect(await downloadedScripts()).not.toMatch(previewCode);
	const cachedPreview = await page.evaluate(async () => {
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			for (const request of await cache.keys()) {
				if (!new URL(request.url).pathname.endsWith('.js')) continue;
				const text = await (await cache.match(request))?.text();
				if (
					text &&
					/care-navigation|care-statistics|care-dialog-fields|diaper-lookalike/.test(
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

	// Opted-in header has been visited, but these preview screens have not.
	await context.setOffline(true);
	await page.goto(`${PRODUCTION_BASE_URL}/feeding?view=pumping`);
	await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Household pumping history' }),
	).toHaveCount(0);
	await page.goto(`${PRODUCTION_BASE_URL}/growth`);
	await page.getByTestId('growth-button').click();
	await expect(page.getByTestId('save-button')).toBeVisible();
	await expect(page.getByTestId('care-dialog-fields')).toHaveCount(0);
	await page.goto(`${PRODUCTION_BASE_URL}/events`);
	await page.getByRole('button', { name: 'Add Entry' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.getByTestId('care-dialog-fields')).toHaveCount(0);
	await page.goto(`${PRODUCTION_BASE_URL}/statistics?view=costs`);
	await expect(page.getByTestId('no-data-message')).toBeVisible();
	await expect(page.getByTestId('care-navigation')).toBeVisible();
	await context.setOffline(false);

	await page.reload();
	await expect(page.getByTestId('care-statistics')).toBeVisible();
	await page.goto(`${PRODUCTION_BASE_URL}/growth`);
	await page.getByTestId('growth-button').click();
	await expect(page.getByTestId('care-dialog-fields')).toBeVisible();
	await page.goto(`${PRODUCTION_BASE_URL}/events`);
	await page.getByRole('button', { name: 'Add Entry' }).click();
	await expect(page.getByTestId('care-dialog-fields')).toBeVisible();
	await page.goto(`${PRODUCTION_BASE_URL}/settings/diapers`);
	await expect(
		page.getByRole('heading', { name: 'Diaper supplies' }),
	).toBeVisible();
	const enabledScript = await downloadedScripts();
	expect(enabledScript).toContain('care-statistics');
	expect(enabledScript).toContain('diaper-lookalike');
	expect(enabledScript).toContain('care-dialog-fields');
});
