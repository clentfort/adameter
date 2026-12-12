import type { Page, WebSocketRoute } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { skipBackupReminder } from './fixtures/test';
import { createRoom } from './helpers/rooms';

function rowCount(page: Page, table: string) {
	return page.evaluate(
		(name) =>
			(
				window as unknown as {
					tinybaseStore: { getRowCount: (table: string) => number };
				}
			).tinybaseStore.getRowCount(name),
		table,
	);
}

async function setup(page: Page) {
	await skipBackupReminder(page.context());
	await page.goto('/');
	await page.getByLabel(/Name/).fill('Ada');
	await page.getByLabel(/Date of Birth/).fill('2024-01-01');
	await page.getByLabel(/Sex/).click();
	await page.getByRole('option', { name: 'Girl' }).click();
	await page.getByRole('button', { name: 'Save Profile' }).click();
	await expect(page.getByText('Welcome to AdaMeter!')).toBeHidden();
}

async function openFeedingFromSharing(page: Page) {
	await page.getByTestId('back-button').click();
	await expect(page.getByTestId('settings-profile')).toBeVisible();
	await page.getByTestId('back-button').click();
	await page.locator('a[href="/feeding"]').first().click();
}

function waitForSave(owner: Page) {
	return owner.waitForResponse(
		(r) =>
			r.url().endsWith('/store') && r.request().method() === 'PUT' && r.ok(),
	);
}

async function createSavedRoom(owner: Page) {
	await setup(owner);
	const saved = waitForSave(owner);
	const room = await createRoom(owner);
	await saved;
	return room;
}

async function share(owner: Page, peer: Page) {
	const room = await createSavedRoom(owner);
	await skipBackupReminder(peer.context());
	await peer.goto('/settings/sharing?room=' + encodeURIComponent(room));
	await peer.getByRole('button', { name: 'Merge & Join' }).click();
	await expect(peer.getByTestId('settings-room-name')).toHaveText(room);
}

test('a session ending in the future cannot be resumed', async ({ page }) => {
	await setup(page);
	await page.goto('/feeding');
	await page.getByRole('button', { name: 'Add Entry' }).click();
	await page.getByLabel('Duration (minutes)').fill('15');
	await page.getByTestId('save-button').click();
	await expect(page.getByTestId('feeding-history-entry')).toBeVisible();
	await expect(page.getByText('Resume', { exact: true })).toBeHidden();
});

test('saving an old manual form leaves a newer timer running', async ({
	browser,
	page,
}) => {
	const peer = await browser.newPage();
	try {
		await share(page, peer);
		await Promise.all([page.goto('/feeding'), peer.goto('/feeding')]);
		await page.getByRole('button', { name: 'Left Breast' }).click();
		await peer.getByRole('button', { name: 'Enter Time Manually' }).click();
		await peer.getByLabel('Duration (minutes)').fill('12');
		await page.getByRole('button', { name: 'End Feeding' }).click();
		await page.getByRole('button', { name: 'Right Breast' }).click();
		await expect(peer.getByTestId('feeding-timer').locator('..')).toContainText(
			'Right',
		);
		await peer.getByTestId('save-button').click();
		await expect(peer.getByRole('dialog')).toBeHidden();
		await expect(peer.getByTestId('feeding-history-entry')).toContainText(
			'12 min',
		);
		await expect(peer.getByTestId('feeding-timer').locator('..')).toContainText(
			'Right',
		);
	} finally {
		await peer.close();
	}
});

test('clear and join keeps local data if the snapshot fails', async ({
	page,
}) => {
	await setup(page);
	await page.goto('/settings/sharing?room=recovery-test');
	await page.route('**/store', (route) => route.fulfill({ status: 503 }));
	const failed = page.waitForResponse((r) => r.status() === 503);
	await page.getByRole('button', { name: 'Clear & Join' }).click();
	await failed;
	await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
	// The error screen obscures the local profile, so inspect it read-only.
	expect(await rowCount(page, 'profiles')).toBe(1);
});

test('a failed room load retries automatically while local data stays available', async ({
	page,
}) => {
	const room = await createSavedRoom(page);
	await page.route('**/store', (route) => route.fulfill({ status: 503 }), {
		times: 1,
	});
	const failed = page.waitForResponse((r) => r.status() === 503);
	await page.reload();
	await failed;
	await expect(page.getByTestId('room-sync-status')).toContainText('Offline');
	await expect(page.getByTestId('room-sync-status')).toContainText(
		'All changes synced',
		{ timeout: 15_000 },
	);
	await expect(page.getByTestId('settings-room-name')).toHaveText(room);
});

test('leaving during reconnect discards the delayed snapshot', async ({
	browser,
	page,
}) => {
	test.setTimeout(60_000);
	const peer = await browser.newPage();
	const release = Promise.withResolvers<void>();
	let socket: WebSocketRoute | undefined;
	let disconnected = false;
	await peer.routeWebSocket(/\/parties\/tinybase\//, (connection) => {
		socket = connection;
		const server = connection.connectToServer();
		server.onMessage((message) => {
			if (!disconnected) connection.send(message);
		});
	});
	try {
		await share(page, peer);
		await openFeedingFromSharing(page);
		const start = page.getByRole('button', { name: 'Left Breast' });
		await expect(start).toBeVisible();
		// Drop live updates so only the reconnect snapshot contains the new timer.
		disconnected = true;
		await peer.route('**/store', (route) =>
			route.abort('internetdisconnected'),
		);
		const saved = waitForSave(page);
		await start.click();
		await saved;
		await page.close();
		const fetched = Promise.withResolvers<void>();
		await peer.route('**/store', async (route) => {
			if (route.request().method() !== 'GET') return route.fallback();
			const response = await route.fetch();
			fetched.resolve();
			await release.promise;
			await route.fulfill({ response });
		});
		if (!socket) throw new Error('Missing room socket');
		await socket.close({ code: 1012 });
		await fetched.promise;
		expect(await rowCount(peer, 'activeSessions')).toBe(0);
		const cancelled = peer.waitForEvent(
			'requestfailed',
			(request) =>
				request.url().endsWith('/store') && request.method() === 'GET',
		);
		await peer.getByRole('button', { name: 'Leave Room' }).click();
		await expect(peer.getByRole('tab', { name: 'Join room' })).toBeVisible();
		release.resolve();
		expect((await cancelled).failure()?.errorText).toContain('ERR_ABORTED');
		await openFeedingFromSharing(peer);
		await expect(
			peer.getByRole('button', { name: 'Left Breast' }),
		).toBeVisible();
		await expect(peer.getByTestId('feeding-timer')).toBeHidden();
	} finally {
		release.resolve();
		await peer.close();
	}
});

test('an overflowing duration can be corrected without crashing validation', async ({
	page,
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await setup(page);
	await page.goto('/feeding');
	await page.getByRole('button', { name: 'Add Entry' }).click();
	const duration = page.getByLabel('Duration (minutes)');
	await duration.fill('999999999999');
	await page.getByTestId('save-button').click();
	await expect(duration).toHaveAttribute('aria-invalid', 'true');
	await duration.fill('15');
	await page.getByTestId('save-button').click();
	await expect(page.getByTestId('feeding-history-entry')).toBeVisible();
	expect(errors).toEqual([]);
});
