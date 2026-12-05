import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STORE_VALUE_CURRENCY, TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import DiapersSettingsPage from './page';

vi.mock('@/contexts/i18n-context', () => ({
	useLanguage: () => ({ locale: 'en-US' }),
}));

vi.mock('@/utils/device-id', () => ({
	getDeviceId: () => 'test-device-id',
}));

vi.mock('next/navigation', () => ({
	useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

vi.mock('nanoid', () => ({ nanoid: () => 'new-purchase' }));

function renderPage() {
	const store = createTestStore();
	store.setValue(STORE_VALUE_CURRENCY, 'EUR');
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'pampers', {
		isReusable: false,
		name: 'Pampers',
	});
	store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'estimated-pampers', {
		diaperCount: 10,
		diaperProductId: 'pampers',
		isEstimated: true,
		purchaseDate: '2026-11-01',
		totalPrice: 3,
	});

	render(
		<TinyBaseTestWrapper store={store}>
			<DiapersSettingsPage />
		</TinyBaseTestWrapper>,
	);

	return store;
}

describe('DiapersSettingsPage purchases', () => {
	it('logs a purchase and updates the average cost per diaper', async () => {
		const user = userEvent.setup();
		const store = renderPage();

		expect(screen.getByText(/avg per item: €0\.30/i)).toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: /purchases/i }));
		expect(screen.getByText(/estimated/i)).toBeInTheDocument();

		await user.click(screen.getByRole('button', { name: /add purchase/i }));
		await user.type(screen.getByLabelText(/number of diapers/i), '90');
		await user.type(screen.getByLabelText(/total price/i), '18');
		await user.click(screen.getByRole('button', { name: /save/i }));

		expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'new-purchase')).toEqual(
			expect.objectContaining({
				diaperCount: 90,
				diaperProductId: 'pampers',
				totalPrice: 18,
			}),
		);
		// (3 + 18) / (10 + 90)
		expect(
			screen.getByText(/average cost per diaper: €0\.21/i),
		).toBeInTheDocument();
	});

	it('confirms an estimated purchase when it is edited', async () => {
		const user = userEvent.setup();
		const store = renderPage();

		await user.click(screen.getByRole('button', { name: /purchases/i }));
		await user.click(screen.getByText(/10 diapers for/i));
		const countInput = screen.getByLabelText(/number of diapers/i);
		await user.clear(countInput);
		await user.type(countInput, '20');
		await user.click(screen.getByRole('button', { name: /save/i }));

		expect(
			store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'estimated-pampers'),
		).toEqual(expect.objectContaining({ diaperCount: 20, totalPrice: 3 }));
		expect(
			store.hasCell(
				TABLE_IDS.DIAPER_PURCHASES,
				'estimated-pampers',
				'isEstimated',
			),
		).toBe(false);
	});

	it('deletes purchases together with their product', async () => {
		const user = userEvent.setup();
		const store = renderPage();

		const productRow = screen.getByText('Pampers').closest('.rounded-xl');
		const buttons = within(productRow as HTMLElement).getAllByRole('button');
		await user.click(buttons.at(-1)!);

		expect(store.getRowIds(TABLE_IDS.DIAPER_PRODUCTS)).toEqual([]);
		expect(store.getRowIds(TABLE_IDS.DIAPER_PURCHASES)).toEqual([]);
	});
});
