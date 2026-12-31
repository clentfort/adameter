import type { ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { subDays } from 'date-fns';
import { useSearchParams } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import { STORE_VALUE_CURRENCY, TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import StatisticsPage from './page';

vi.mock('@/contexts/i18n-context', () => ({
	useLanguage: () => ({ locale: 'en-US' }),
}));

vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace: vi.fn() }),
	useSearchParams: vi.fn(),
}));

// Charts need a canvas and only render once they are scrolled to.
vi.mock('./components/deferred-section', () => ({
	default: ({ fallback }: { fallback: ReactNode }) => fallback,
}));

const PROFILES = {
	ben: { color: 'bg-green-500', name: 'Ben', trackFeeding: false },
	mia: { color: 'bg-red-500', name: 'Mia', trackDiapers: false },
};

function createStore() {
	const store = createTestStore();
	store.setValue(STORE_VALUE_CURRENCY, 'EUR');
	store.setTable(TABLE_IDS.PROFILES, PROFILES);
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
		costPerDiaper: 0.1,
		isReusable: true,
		name: 'Cloth',
		upfrontCost: 10,
	});
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'pampers', {
		isReusable: false,
		name: 'Pampers',
	});
	store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'buy', {
		diaperCount: 100,
		diaperProductId: 'pampers',
		purchaseDate: '2020-01-01',
		totalPrice: 60,
	});
	for (const [profileId, count, diaperProductId] of [
		['mia', 6, 'cloth'],
		['ben', 4, 'cloth'],
		['ben', 2, 'pampers'],
	] as const) {
		for (let index = 0; index < count; index++) {
			store.setRow(
				TABLE_IDS.DIAPER_CHANGES,
				`${profileId}-${diaperProductId}-${index}`,
				{
					containsStool: false,
					containsUrine: true,
					diaperProductId,
					profileId,
					timestamp: subDays(new Date(), index % 5).toISOString(),
				},
			);
		}
	}
	return store;
}

function renderPage({
	child,
	store = createStore(),
	tab = '',
}: {
	child: keyof typeof PROFILES;
	store?: ReturnType<typeof createStore>;
	tab?: string;
}) {
	window.localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, child);
	vi.mocked(useSearchParams).mockReturnValue(
		new URLSearchParams(tab && { tab }) as ReturnType<typeof useSearchParams>,
	);
	return render(
		<TinyBaseTestWrapper store={store}>
			<StatisticsPage />
		</TinyBaseTestWrapper>,
	);
}

function getTabNames() {
	const [tabList] = screen.getAllByRole('tablist');
	return within(tabList)
		.getAllByRole('tab')
		.map((tab) => tab.textContent);
}

describe('StatisticsPage', () => {
	beforeEach(() => {
		window.localStorage.clear();
		vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
	});

	it('shows the tabs a child tracks, and costs as long as any child uses diapers', () => {
		const { unmount } = renderPage({ child: 'ben' });
		expect(getTabNames()).toEqual(['Diapers', 'Costs', 'Growth']);
		expect(screen.getByRole('tab', { name: 'Diapers' })).toHaveAttribute(
			'aria-selected',
			'true',
		);
		unmount();

		renderPage({ child: 'mia', tab: 'diapers' });
		expect(getTabNames()).toEqual(['Feeding', 'Costs', 'Growth']);
		// The tab in the URL is not available for this child.
		expect(screen.getByRole('tab', { name: 'Feeding' })).toHaveAttribute(
			'aria-selected',
			'true',
		);
	});

	it('keeps the tab in the URL', async () => {
		const replaceState = vi.spyOn(window.history, 'replaceState');
		renderPage({ child: 'ben' });

		await userEvent.click(screen.getByRole('tab', { name: 'Costs' }));

		expect(replaceState).toHaveBeenCalledWith(null, '', '?tab=costs');
	});

	it('has no time range on the growth tab', () => {
		renderPage({ child: 'ben', tab: 'growth' });
		expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
	});

	it('shows the same household costs for every child', () => {
		for (const child of ['ben', 'mia'] as const) {
			const { unmount } = renderPage({ child, tab: 'costs' });

			// 10 cloth uses at 0.10 and 2 disposables at 0.60.
			const costs = within(screen.getByTestId('household-costs-card'));
			expect(costs.getByText('€2.20')).toBeInTheDocument();
			expect(costs.getByText('Mia').nextElementSibling).toHaveTextContent(
				'€0.60',
			);
			expect(costs.getByText('Ben').nextElementSibling).toHaveTextContent(
				'€1.60',
			);

			// The upfront cost of 10 counts once: 10 × (0.60 − 0.10) − 10.
			const cloth = within(screen.getByTestId('cloth-investment-card'));
			expect(cloth.getByText('€5.00 to go')).toBeInTheDocument();
			expect(cloth.getByRole('progressbar')).toHaveAttribute(
				'aria-valuenow',
				'50',
			);
			expect(cloth.getByText('Mia').nextElementSibling).toHaveTextContent(
				'6 uses',
			);
			unmount();
		}
	});

	it('explains missing prices instead of treating them as zero', () => {
		const store = createStore();
		act(() => {
			store.delTable(TABLE_IDS.DIAPER_PURCHASES);
		});
		renderPage({ child: 'ben', store, tab: 'costs' });

		expect(screen.getByText(/2 diaper changes are not/i)).toBeInTheDocument();
		expect(
			screen.getByText(/log a purchase of disposable diapers/i),
		).toBeInTheDocument();
		expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
	});

	it('credits a potty hit in a cloth diaper only once', () => {
		const store = createStore();
		const hit = {
			containsStool: false,
			containsUrine: false,
			pottyUrine: true,
		};
		const timestamp = new Date().toISOString();
		store.setPartialRow(TABLE_IDS.DIAPER_CHANGES, 'mia-cloth-0', hit);
		store.setRow(TABLE_IDS.DIAPER_CHANGES, 'potty', {
			...hit,
			profileId: 'mia',
			timestamp,
		});
		renderPage({ child: 'ben', store, tab: 'costs' });

		const card = screen.getByText('Potty Savings').closest('[data-slot=card]');
		expect(card).toHaveTextContent('€0.60');
	});

	it('keeps the history of a removed child in the household costs', () => {
		const store = createStore();
		store.delRow(TABLE_IDS.PROFILES, 'mia');
		renderPage({ child: 'ben', store, tab: 'costs' });

		const cloth = within(screen.getByTestId('cloth-investment-card'));
		expect(cloth.getByText('€5.00 to go')).toBeInTheDocument();
		expect(cloth.getByText('Other').nextElementSibling).toHaveTextContent(
			'6 uses',
		);
	});
});
