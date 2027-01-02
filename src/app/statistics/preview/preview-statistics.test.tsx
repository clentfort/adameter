import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import StatisticsPage from '../page';

let view = '';
vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(view),
}));

// The pages load these on demand, which can take a while on a busy machine.
beforeAll(async () => {
	await import('./preview-statistics');
});

function setup({ enabled = true, params = '' } = {}) {
	view = params;
	if (enabled) localStorage.setItem(STORAGE_KEYS.CARE_LAYOUT, 'true');
	localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'robin');
	const store = createTestStore();
	store.setRow(TABLE_IDS.PROFILES, 'robin', { name: 'Robin' });
	store.setRow(TABLE_IDS.PROFILES, 'alex', { name: 'Alex' });
	for (const [id, profileId, date, product] of [
		['a', 'robin', '2025-03-19', 'disposable'],
		['b', 'alex', '2025-03-19', 'cloth'],
		['c', 'robin', '2025-03-18', 'disposable'],
		['d', 'robin', '2025-03-18', 'disposable'],
		['e', 'robin', '2025-03-20', 'disposable'],
	]) {
		store.setRow(TABLE_IDS.DIAPER_CHANGES, id, {
			containsStool: false,
			containsUrine: true,
			diaperProductId: product,
			profileId,
			timestamp: `${date}T09:00:00Z`,
		});
	}
	store.setRow(TABLE_IDS.EVENTS, 'break', {
		excludeFromRecords: true,
		profileId: 'robin',
		startDate: '2025-03-18T07:00:00Z',
		title: 'Care break',
		type: 'point',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'disposable', {
		archived: true,
		isReusable: false,
		name: 'Same product',
		profileId: 'robin',
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
		costPerDiaper: 0,
		isReusable: true,
		name: 'Same product',
		profileId: 'alex',
		upfrontCost: 2,
	});
	store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'actual', {
		diaperCount: 20,
		diaperProductId: 'disposable',
		profileId: 'robin',
		purchaseDate: '2025-03-19',
		totalPrice: 10,
	});
	store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'modeled', {
		diaperCount: 10,
		diaperProductId: 'disposable',
		isEstimated: true,
		profileId: 'robin',
		purchaseDate: '2025-03-18',
		totalPrice: 5,
	});
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			disconnect() {}
			observe() {}
			unobserve() {}
		},
	);
	render(
		<TinyBaseTestWrapper store={store}>
			<StatisticsPage />
		</TinyBaseTestWrapper>,
	);
}

describe('statistics layout preview', () => {
	beforeEach(() => {
		localStorage.clear();
		vi.setSystemTime(new Date('2025-03-20T12:00:00Z'));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('keeps classic statistics off by default even if the preview URL is opened', () => {
		setup({ enabled: false, params: 'view=costs' });
		expect(screen.getByRole('heading', { name: 'Statistics' })).toBeVisible();
		expect(screen.queryByTestId('care-statistics')).not.toBeInTheDocument();
	});

	it('shows every section on one page, each one tap away', async () => {
		setup();
		const index = await screen.findByRole('navigation', {
			name: 'Statistics sections',
		});
		expect(
			within(index)
				.getAllByRole('link')
				.map((link) => link.getAttribute('href')),
		).toEqual(['#feeding', '#diapers', '#growth', '#money']);
		const page = within(screen.getByTestId('care-statistics'));
		const sections = page.getAllByRole('region').filter((region) => region.id);
		expect(sections.map((section) => section.id)).toEqual([
			'feeding',
			'diapers',
			'growth',
			'money',
		]);
		const diapers = screen.getByRole('region', { name: 'Diapers' });
		const total = within(diapers)
			.getByText('Total Changes')
			.closest<HTMLElement>('[data-testid=stats-card]')!;
		expect(within(total).getAllByText('3')[0]).toBeVisible();
	});

	it('shows records with the record-only event exclusions without opening anything', async () => {
		setup({ params: 'view=details' });
		const diapers = await screen.findByRole('region', { name: 'Diapers' });
		const record = within(diapers)
			.getByText('Most diaper changes in a day')
			.closest<HTMLElement>('[data-testid=stats-card]')!;
		expect(within(record).getByText('Mar 19, 2025')).toBeVisible();
	});

	it('counts both siblings in the costs and keeps the cloth payback apart from the period', async () => {
		setup({ params: 'view=costs' });
		const costs = within(await screen.findByRole('region', { name: 'Costs' }));
		const cloth = within(
			costs.getByRole('region', { name: 'Cloth diapers since the start' }),
		);
		const tile = (title: string) =>
			within(
				costs
					.getByText(title)
					.closest<HTMLElement>('[data-testid=stats-card]')!,
			);
		expect(costs.getByText('Robin')).toBeVisible();
		expect(costs.getByText('Alex')).toBeVisible();
		// Prices made up from an old manual cost are not money that was paid.
		expect(tile('Paid').getByText('£10.00')).toBeVisible();
		expect(tile('Used (estimated)').getByText('£1.50')).toBeVisible();
		expect(cloth.getByText('£1.50 to break even')).toBeVisible();

		await userEvent.click(screen.getByRole('radio', { name: 'All' }));
		expect(tile('Used (estimated)').getByText('£2.00')).toBeVisible();
		expect(cloth.getByText('£1.50 to break even')).toBeVisible();
	});
});
