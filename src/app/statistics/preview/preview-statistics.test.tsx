import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
		expect(
			screen.queryByRole('heading', { name: 'Household diaper costs' }),
		).not.toBeInTheDocument();
	});

	it('names the selected child and links to details and household finances', async () => {
		setup();
		expect(await screen.findByRole('heading', { name: 'Robin' })).toBeVisible();
		const logs = screen.getByText('Diaper and potty logs').parentElement!;
		expect(within(logs).getByText('3')).toBeVisible();
		expect(
			screen.getByRole('link', { name: 'Activity, records and growth' }),
		).toHaveAttribute('href', '/statistics?view=details');
		expect(
			screen.getByRole('link', { name: 'Household diaper costs' }),
		).toHaveAttribute('href', '/statistics?view=costs');
	});

	it('keeps the existing record-only event exclusions in the details view', async () => {
		setup({ params: 'view=details' });
		const records = await screen.findByText('Personal records');
		expect(
			screen.queryByText('Most diaper changes in a day'),
		).not.toBeInTheDocument();
		await userEvent.click(records);
		const record = await screen.findByText('Most diaper changes in a day');
		expect(
			within(record.parentElement!).getByText('Mar 19, 2025'),
		).toBeVisible();
	});

	it('uses both siblings on the costs page and does not change all-time cloth payback when the period changes', async () => {
		setup({ params: 'view=costs' });
		const usage = await screen.findByRole('region', {
			name: 'Estimated cost of diapers used',
		});
		const cash = screen.getByRole('region', {
			name: 'Recorded disposable purchases',
		});
		const cloth = screen.getByRole('region', {
			name: 'Cloth payback over all time',
		});
		expect(within(usage).getByText('Robin')).toBeVisible();
		expect(within(usage).getByText('Alex')).toBeVisible();
		expect(within(usage).getAllByText('£2.00')).toHaveLength(2);
		expect(within(cash).getByText('£10.00')).toBeVisible();
		expect(within(cloth).getByText('£1.50 to break even')).toBeVisible();
		await userEvent.selectOptions(
			screen.getByRole('combobox', { name: 'Period' }),
			'7',
		);
		expect(within(usage).getAllByText('£1.50')).toHaveLength(2);
		expect(within(cloth).getByText('£1.50 to break even')).toBeVisible();
	});
});
