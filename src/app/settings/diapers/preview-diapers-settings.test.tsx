import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import { STORE_VALUE_CURRENCY, TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import DiapersSettingsPage from './page';

vi.mock('@/contexts/i18n-context', () => ({
	useLanguage: () => ({ locale: 'en-US' }),
}));
vi.mock('@/utils/device-id', () => ({ getDeviceId: () => 'test-device' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(() => {
	localStorage.removeItem(STORAGE_KEYS.SELECTED_PROFILE_ID);
	localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, 'true');
});

function setup({ seeded = true } = {}) {
	const store = createTestStore();
	store.setValue(STORE_VALUE_CURRENCY, 'EUR');
	store.setTable(TABLE_IDS.PROFILES, {
		ada: { name: 'Ada' },
		ben: { name: 'Ben' },
	});
	if (seeded) {
		store.setTable(TABLE_IDS.DIAPER_PRODUCTS, {
			'ada-cloth': {
				isReusable: true,
				name: 'Washable',
				profileId: 'ada',
				upfrontCost: 20,
			},
			'ada-other': { isReusable: false, name: 'Cloud', profileId: 'ada' },
			'ada-pampers': { isReusable: false, name: 'Pampers', profileId: 'ada' },
			'ben-only': { isReusable: false, name: 'Ben Night', profileId: 'ben' },
			'ben-pampers': { isReusable: false, name: 'Pampers', profileId: 'ben' },
		});
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'ada-purchase', {
			deviceId: 'other-device',
			diaperCount: 20,
			diaperProductId: 'ada-pampers',
			isEstimated: true,
			profileId: 'ada',
			purchaseDate: '2026-03-16',
			totalPrice: 6,
		});
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'ada-change', {
			containsStool: false,
			containsUrine: true,
			diaperProductId: 'ada-pampers',
			profileId: 'ada',
			timestamp: '2026-03-16T08:30:00Z',
		});
	}

	render(
		<TinyBaseTestWrapper store={store}>
			<DiapersSettingsPage />
		</TinyBaseTestWrapper>,
	);
	return { store, user: userEvent.setup() };
}

describe('diaper settings care preview', () => {
	it('keeps the existing page by default', () => {
		localStorage.removeItem(STORAGE_KEYS.CARE_LAYOUT);
		setup();
		expect(
			screen.getByRole('heading', { name: 'Diaper Products' }),
		).toBeVisible();
		expect(
			screen.queryByRole('button', { name: 'Log purchase' }),
		).not.toBeInTheDocument();
	});

	it('logs a first purchase and creates the disposable product only on save for the chosen profile', async () => {
		const { store, user } = setup({ seeded: false });
		await user.click(
			await screen.findByRole('button', { name: 'Log purchase' }),
		);
		const dialog = within(screen.getByRole('dialog', { name: 'Log purchase' }));
		await user.selectOptions(dialog.getByLabelText('Profile'), 'ben');
		const lookup = dialog.getByRole('combobox', { name: 'Product' });
		await user.type(lookup, 'Little Cloud');
		await user.keyboard('{ArrowDown}{Enter}');
		expect(
			dialog.getByText(
				'This disposable product will be created when you save.',
			),
		).toBeVisible();
		expect(store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS)).toEqual([]);
		await user.type(dialog.getByLabelText('Number of Diapers'), '30');
		await user.type(dialog.getByLabelText('Total Price'), '9');
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		const [productId] = store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS);
		const [purchaseId] = store.getRowIds(TABLE_IDS.DIAPER_PURCHASES);
		expect(store.getRow(TABLE_IDS.DIAPER_PRODUCTS, productId)).toMatchObject({
			isReusable: false,
			name: 'Little Cloud',
			profileId: 'ben',
		});
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, purchaseId)).toMatchObject({
			diaperCount: 30,
			diaperProductId: productId,
			profileId: 'ben',
			totalPrice: 9,
		});
		expect(screen.getByRole('region', { name: 'Purchases' })).toHaveTextContent(
			/Little Cloud\s*Ben/,
		);
		expect(screen.getByRole('button', { name: 'Log purchase' })).toHaveFocus();
	});

	it('shows near names without merging them and requires explicit reuse for a normalized duplicate', async () => {
		const { store, user } = setup();
		await user.click(
			await screen.findByRole('button', { name: 'Log purchase' }),
		);
		const dialog = within(screen.getByRole('dialog'));
		const lookup = dialog.getByRole('combobox', { name: 'Product' });
		await user.type(lookup, 'Pamper');
		expect(screen.getByRole('option', { name: /Pampers.*Ada/ })).toBeVisible();
		expect(screen.getByRole('option', { name: /Create Pamper/ })).toBeVisible();
		await user.clear(lookup);
		await user.type(lookup, ' PaMPERS  ');
		expect(
			screen.queryByRole('option', { name: /create/i }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole('option', { name: /Pampers.*Ben/ }),
		).not.toBeInTheDocument();
		await user.keyboard('{Escape}');
		expect(screen.getByRole('dialog')).toBeVisible();
		await user.type(dialog.getByLabelText('Number of Diapers'), '10');
		await user.type(dialog.getByLabelText('Total Price'), '2');
		expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
		await user.click(lookup);
		await user.click(screen.getByRole('option', { name: /Pampers.*Ada/ }));
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(store.getRowCount(TABLE_IDS.DIAPER_PRODUCTS)).toBe(5);
		expect(
			Object.values(store.getTable(TABLE_IDS.DIAPER_PURCHASES)),
		).toContainEqual(
			expect.objectContaining({
				diaperCount: 10,
				diaperProductId: 'ada-pampers',
				profileId: 'ada',
			}),
		);
	});

	it('lists household purchases and retargets from the same form without moving the owner or touching diaper changes', async () => {
		const { store, user } = setup();
		act(() => {
			localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'ben');
			window.dispatchEvent(new Event('storage'));
		});
		const changes = store.getTable(TABLE_IDS.DIAPER_CHANGES);
		const purchases = within(
			await screen.findByRole('region', { name: 'Purchases' }),
		);
		const estimatedPurchase = purchases.getByRole('button', {
			name: /Pampers Ada/,
		});
		expect(estimatedPurchase).toHaveAccessibleDescription(/Estimated/);
		await user.click(estimatedPurchase);
		const dialog = within(
			screen.getByRole('dialog', { name: 'Edit purchase' }),
		);
		expect(dialog.getByText('Profile: Ada')).toBeVisible();
		const lookup = dialog.getByRole('combobox', { name: 'Product' });
		await user.clear(lookup);
		await user.type(lookup, 'Ben Night');
		expect(
			screen.queryByRole('option', { name: /Ben Night/ }),
		).not.toBeInTheDocument();
		await user.clear(lookup);
		await user.type(lookup, 'Cloud');
		await user.click(screen.getByRole('option', { name: /Cloud.*Ada/ }));
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(store.getTable(TABLE_IDS.DIAPER_CHANGES)).toEqual(changes);
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'ada-purchase')).toEqual({
			deviceId: 'other-device',
			diaperCount: 20,
			diaperProductId: 'ada-other',
			isEstimated: true,
			profileId: 'ada',
			purchaseDate: '2026-03-16',
			totalPrice: 6,
		});
	});

	it('keeps archive and restore non-destructive and edits reusable costs outside the purchase flow', async () => {
		const { store, user } = setup();
		const purchase = store.getTable(TABLE_IDS.DIAPER_PURCHASES);
		const changes = store.getTable(TABLE_IDS.DIAPER_CHANGES);
		await user.click(
			await screen.findByRole('button', { name: 'Archive Pampers for Ada' }),
		);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-pampers', 'archived'),
		).toBe(true);
		expect(store.getTable(TABLE_IDS.DIAPER_PURCHASES)).toEqual(purchase);
		expect(store.getTable(TABLE_IDS.DIAPER_CHANGES)).toEqual(changes);
		await user.click(screen.getByText('Archived products'));
		await user.click(
			screen.getByRole('button', { name: 'Restore Pampers for Ada' }),
		);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-pampers', 'archived'),
		).toBe(false);

		await user.click(
			screen.getByRole('button', { name: /Washable.*Reusable for Ada/ }),
		);
		const dialog = within(screen.getByRole('dialog', { name: 'Edit product' }));
		const cost = dialog.getByLabelText('Upfront Cost');
		await user.clear(cost);
		await user.type(cost, '23');
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-cloth', 'upfrontCost'),
		).toBe(23);
	});

	it('revalidates a draft against synced changes and never writes an orphaned product', async () => {
		const { store, user } = setup({ seeded: false });
		await user.click(
			await screen.findByRole('button', { name: 'Log purchase' }),
		);
		const dialog = within(screen.getByRole('dialog'));
		await user.type(dialog.getByRole('combobox', { name: 'Product' }), 'Cloud');
		await user.click(screen.getByRole('option', { name: /Create Cloud/ }));
		await user.type(dialog.getByLabelText('Number of Diapers'), '20');
		await user.type(dialog.getByLabelText('Total Price'), '0');
		act(() => {
			store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'synced', {
				isReusable: false,
				name: 'CLOUD',
				profileId: 'ada',
			});
		});
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(dialog.getByRole('alert')).toHaveTextContent(
			/already has a product/,
		);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS)).toEqual(['synced']);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PURCHASES)).toEqual([]);
	});
});
