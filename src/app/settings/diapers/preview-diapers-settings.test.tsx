import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

// The pages load these on demand, which can take a while on a busy machine.
beforeAll(async () => {
	await import('./preview-diapers-settings');
});

beforeEach(() => {
	localStorage.removeItem(STORAGE_KEYS.SELECTED_PROFILE_ID);
	localStorage.removeItem(STORAGE_KEYS.SEPARATE_PRODUCTS);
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

	it('logs a first household purchase without asking for a profile and creates the product only on save', async () => {
		const { store, user } = setup({ seeded: false });
		act(() => {
			localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'ben');
			window.dispatchEvent(new Event('storage'));
		});
		await user.click(
			await screen.findByRole('button', { name: 'Log purchase' }),
		);
		const dialog = within(screen.getByRole('dialog', { name: 'Log purchase' }));
		expect(dialog.queryByLabelText('Profile')).not.toBeInTheDocument();
		expect(dialog.queryByText(/Ada|Ben/)).not.toBeInTheDocument();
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
			'Little Cloud',
		);
		expect(screen.queryByText(/Ada|Ben/)).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Log purchase' })).toHaveFocus();
	});

	it('searches the whole household by near name, keeps identical old names apart and files the receipt under the product', async () => {
		const { store, user } = setup();
		await user.click(
			await screen.findByRole('button', { name: 'Log purchase' }),
		);
		const dialog = within(screen.getByRole('dialog'));
		const lookup = dialog.getByRole('combobox', { name: 'Product' });
		await user.type(lookup, 'Pamper');
		expect(
			screen.getByRole('option', { name: /Pampers.*Last bought Mar 16, 2026/ }),
		).toBeVisible();
		expect(
			screen.getByRole('option', { name: /Pampers.*No purchases yet/ }),
		).toBeVisible();
		expect(screen.getByRole('option', { name: /Create Pamper/ })).toBeVisible();
		await user.clear(lookup);
		await user.type(lookup, ' PaMPERS  ');
		expect(
			screen.queryByRole('option', { name: /create/i }),
		).not.toBeInTheDocument();
		expect(screen.queryByText(/Ada|Ben(?! Night)/)).not.toBeInTheDocument();
		await user.keyboard('{Escape}');
		expect(screen.getByRole('dialog')).toBeVisible();
		await user.type(dialog.getByLabelText('Number of Diapers'), '10');
		await user.type(dialog.getByLabelText('Total Price'), '2');
		expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
		await user.click(lookup);
		await user.click(
			screen.getByRole('option', { name: /Pampers.*No purchases yet/ }),
		);
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(store.getRowCount(TABLE_IDS.DIAPER_PRODUCTS)).toBe(5);
		expect(
			Object.values(store.getTable(TABLE_IDS.DIAPER_PURCHASES)),
		).toContainEqual(
			expect.objectContaining({
				diaperCount: 10,
				diaperProductId: 'ben-pampers',
				profileId: 'ben',
			}),
		);
	});

	it('corrects a receipt to a product first recorded elsewhere, keeping its identity and estimate without touching diaper changes', async () => {
		const { store, user } = setup();
		const changes = store.getTable(TABLE_IDS.DIAPER_CHANGES);
		const products = store.getTable(TABLE_IDS.DIAPER_PRODUCTS);
		const purchases = within(
			await screen.findByRole('region', { name: 'Purchases' }),
		);
		const estimatedPurchase = purchases.getByRole('button', {
			name: 'Pampers Mar 16, 2026',
		});
		expect(estimatedPurchase).toHaveAccessibleDescription(/Estimated/);
		await user.click(estimatedPurchase);
		const dialog = within(
			screen.getByRole('dialog', { name: 'Edit purchase' }),
		);
		expect(dialog.queryByText(/Profile/)).not.toBeInTheDocument();
		const lookup = dialog.getByRole('combobox', { name: 'Product' });
		await user.clear(lookup);
		await user.type(lookup, 'Ben Nihgt');
		expect(screen.queryByRole('option', { name: /Ben Night/ })).toBeNull();
		await user.clear(lookup);
		await user.type(lookup, 'Ben Nigt');
		await user.keyboard('{ArrowDown}{Enter}');
		expect(lookup).toHaveValue('Ben Night');
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(store.getTable(TABLE_IDS.DIAPER_CHANGES)).toEqual(changes);
		expect(store.getTable(TABLE_IDS.DIAPER_PRODUCTS)).toEqual(products);
		// Cross-owner correction files the receipt under its new product for Classic.
		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'ada-purchase')).toEqual({
			deviceId: 'other-device',
			diaperCount: 20,
			diaperProductId: 'ben-only',
			isEstimated: true,
			profileId: 'ben',
			purchaseDate: '2026-03-16',
			totalPrice: 6,
		});
	});

	it('takes a used product out of use without touching its history, and deletes an unused one', async () => {
		const { store, user } = setup();
		const purchases = store.getTable(TABLE_IDS.DIAPER_PURCHASES);
		const changes = store.getTable(TABLE_IDS.DIAPER_CHANGES);
		const open = async (name: string, index = 0) => {
			await user.click(
				(await screen.findAllByRole('button', { name }))[index]!,
			);
			return within(screen.getByRole('dialog', { name: 'Edit product' }));
		};
		const [first] = await screen.findAllByRole('button', {
			name: 'Pampers Disposable',
		});
		await user.click(first!);
		await user.click(screen.getByRole('button', { name: 'No longer in use' }));
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-pampers', 'archived'),
		).toBe(true);
		expect(store.getTable(TABLE_IDS.DIAPER_PURCHASES)).toEqual(purchases);
		expect(store.getTable(TABLE_IDS.DIAPER_CHANGES)).toEqual(changes);
		await user.click(screen.getByText('No longer in use (1)'));
		const products = within(screen.getByRole('region', { name: 'Products' }));
		await user.click(
			products.getAllByRole('button', { name: 'Pampers Disposable' }).at(-1)!,
		);
		await user.click(screen.getByRole('button', { name: 'Use again' }));
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-pampers', 'archived'),
		).toBe(false);

		const cloth = await open('Washable Reusable');
		const cost = cloth.getByLabelText('Upfront Cost');
		await user.clear(cost);
		await user.type(cost, '23');
		await user.click(cloth.getByRole('button', { name: 'Save' }));
		expect(
			store.getCell(TABLE_IDS.DIAPER_PRODUCTS, 'ada-cloth', 'upfrontCost'),
		).toBe(23);

		const unused = await open('Cloud Disposable');
		await user.click(unused.getByRole('button', { name: 'Delete product' }));
		expect(store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, 'ada-other')).toBe(false);
	});

	it('offers to merge a product that was entered twice and remembers a no', async () => {
		const { store, user } = setup();
		const question = await screen.findByText(/exists twice/);
		expect(question).toHaveTextContent('Pampers exists twice. Is it the same?');
		await user.click(screen.getByRole('button', { name: 'No' }));
		expect(screen.queryByText(/exists twice/)).not.toBeInTheDocument();
		expect(store.getRowCount(TABLE_IDS.DIAPER_PRODUCTS)).toBe(5);
		expect(localStorage.getItem(STORAGE_KEYS.SEPARATE_PRODUCTS)).toBe(
			'["ada-pampers|ben-pampers"]',
		);
	});

	it('merges when a typo is renamed to a product that exists', async () => {
		const { store, user } = setup();
		await user.click(
			await screen.findByRole('button', { name: 'Ben Night Disposable' }),
		);
		const dialog = within(screen.getByRole('dialog', { name: 'Edit product' }));
		const name = dialog.getByLabelText('Product Name');
		await user.clear(name);
		await user.type(name, 'cloud');
		await user.click(dialog.getByRole('button', { name: 'Save' }));
		expect(dialog.getByRole('alert')).toHaveTextContent('exists already');
		await user.click(dialog.getByRole('button', { name: 'Merge' }));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, 'ben-only')).toBe(false);
		expect(store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, 'ada-other')).toBe(true);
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
		expect(dialog.getByRole('alert')).toHaveTextContent(/already exists/);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS)).toEqual(['synced']);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PURCHASES)).toEqual([]);
	});
});
