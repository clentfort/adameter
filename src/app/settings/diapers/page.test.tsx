import {
	act,
	render,
	renderHook,
	screen,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useHiddenDiaperProductIds } from '@/hooks/use-diaper-product-visibility';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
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

describe('DiapersSettingsPage children', () => {
	it('hides a shared product for one child only and cleans up with the product', async () => {
		const user = userEvent.setup();
		const store = createTestStore();
		store.setRow(TABLE_IDS.PROFILES, 'mia', { name: 'Mia' });
		store.setRow(TABLE_IDS.PROFILES, 'ben', { name: 'Ben' });
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
			isReusable: true,
			name: 'Cloth',
		});
		const { result } = renderHook(
			() => ({
				hidden: useHiddenDiaperProductIds(),
				select: useSelectedProfileId()[1],
			}),
			{
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>
						<DiapersSettingsPage />
						{children}
					</TinyBaseTestWrapper>
				),
			},
		);

		const mia = screen.getByRole('button', { name: 'Mia' });
		const ben = screen.getByRole('button', { name: 'Ben' });
		expect(mia).toHaveAttribute('aria-pressed', 'true');
		expect(ben).toHaveAttribute('aria-pressed', 'true');

		await user.click(ben);
		expect(mia).toHaveAttribute('aria-pressed', 'true');
		expect(ben).toHaveAttribute('aria-pressed', 'false');

		act(() => result.current.select('mia'));
		expect([...result.current.hidden]).toEqual([]);
		act(() => result.current.select('ben'));
		expect([...result.current.hidden]).toEqual(['cloth']);

		await user.click(ben);
		expect([...result.current.hidden]).toEqual([]);

		await user.click(ben);
		const row = screen.getByText('Cloth').closest('.rounded-xl');
		const buttons = within(row as HTMLElement).getAllByRole('button');
		await user.click(buttons[1]);
		expect(store.hasTable(TABLE_IDS.DIAPER_PRODUCT_VISIBILITY)).toBe(false);
	});

	it('does not ask about visibility with one child', () => {
		const store = createTestStore();
		store.setRow(TABLE_IDS.PROFILES, 'mia', { name: 'Mia' });
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
			isReusable: true,
			name: 'Cloth',
		});
		render(
			<TinyBaseTestWrapper store={store}>
				<DiapersSettingsPage />
			</TinyBaseTestWrapper>,
		);
		expect(screen.queryByText(/show for/i)).not.toBeInTheDocument();
	});
});
