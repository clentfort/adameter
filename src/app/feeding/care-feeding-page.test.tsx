import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import { createMergeableStore } from 'tinybase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CareHeader from '@/components/root-layout/care-header';
import { DataSynchronizationContext } from '@/contexts/data-synchronization-context';
import { TinybaseIndexesProvider } from '@/contexts/tinybase-indexes-context';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_SELECTED_PROFILE_ID,
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import { TinyBaseTestWrapper } from '@/test-utils/tinybase-test-wrapper';
import {
	getFeedingTimerRowId,
	getPumpTimerRowId,
} from '@/types/active-session';
import CareFeedingPage from './care-feeding-page';

const navigation = vi.hoisted(() => ({
	replace: vi.fn(),
	searchParams: new URLSearchParams(),
}));
vi.mock('next/navigation', () => ({
	usePathname: () => '/feeding',
	useRouter: () => ({ replace: navigation.replace }),
	useSearchParams: () => navigation.searchParams,
}));

function household() {
	const store = createMergeableStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'mika', {
		name: 'Mika',
		trackFeeding: false,
	});
	store.setValue(STORE_VALUE_SELECTED_PROFILE_ID, 'ada');
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	return store;
}

function renderPage(store: ReturnType<typeof household>) {
	const app = () => (
		<DataSynchronizationContext.Provider
			value={{
				isHydrated: true,
				joinRoom() {},
				joinStrategy: 'merge',
				leaveRoom() {},
				resetJoinStrategy() {},
				room: 'test-household',
			}}
		>
			<TinyBaseTestWrapper store={store}>
				<TinybaseIndexesProvider>
					<CareHeader />
					<CareFeedingPage />
				</TinybaseIndexesProvider>
			</TinyBaseTestWrapper>
		</DataSynchronizationContext.Provider>
	);
	const { rerender } = render(app());

	// Simulate arrival at a URL from a Next Link or browser history.
	return (href: string) => {
		navigation.searchParams = new URL(href, window.location.href).searchParams;
		rerender(app());
	};
}

function browse(profileId: string) {
	act(() => {
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, profileId);
		window.dispatchEvent(
			new StorageEvent('storage', { key: STORAGE_KEYS.SELECTED_PROFILE_ID }),
		);
	});
}

function primaryLink(name: 'Feeding' | 'Pumping') {
	return within(
		screen.getByRole('navigation', { name: 'Main navigation' }),
	).getByRole('link', { name });
}

const timestamp = '2026-01-01T10:00:00.000Z';

function seedHistory(store: ReturnType<typeof household>) {
	store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'ada-feed', {
		breast: 'left',
		endTime: timestamp,
		profileId: 'ada',
		startTime: timestamp,
		type: 'breast',
	});
	store.setRow(TABLE_IDS.PUMPING_SESSIONS, 'household-pump', {
		endTime: timestamp,
		side: 'right',
		startTime: timestamp,
	});
}

beforeEach(() => {
	localStorage.clear();
	localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'ada');
	navigation.replace.mockClear();
	navigation.searchParams = new URLSearchParams();
});

afterEach(() => {
	cleanup();
	localStorage.clear();
});

describe('Feeding preview', () => {
	it('switches the browsed child on the same route even with both kinds of entries on the same day', () => {
		const store = household();
		seedHistory(store);
		renderPage(store);
		expect(screen.getByTestId('feeding-history-entry')).toBeVisible();
		expect(
			screen.queryByTestId('pumping-history-entry'),
		).not.toBeInTheDocument();

		// The previous mixed history switched hooks on an already mounted date row.
		browse('mika');
		expect(
			screen.getByRole('heading', { name: 'Feeding overview' }),
		).toBeVisible();
		expect(
			screen.queryByTestId('feeding-history-entry'),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole('button', { name: 'Add Entry' }),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'Switch to Ada' }));

		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('ada');
		expect(store.getValue(STORE_VALUE_SELECTED_PROFILE_ID)).toBe('ada');
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByTestId('feeding-history-entry')).toBeVisible();
		expect(navigation.replace).not.toHaveBeenCalled();
	});

	it('shows other children with their live or most recent feed and keeps the live rows first', () => {
		const store = household();
		seedHistory(store);
		store.setRow(TABLE_IDS.PROFILES, 'jo', { name: 'Jo', trackFeeding: false });
		store.setRow(TABLE_IDS.PROFILES, 'ben', { name: 'Ben' });
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('jo'), {
			contents: 'formula',
			profileId: 'jo',
			sessionId: 'running-jo',
			startTime: new Date().toISOString(),
			type: 'bottle',
		});
		browse('mika');
		renderPage(store);

		const overview = within(
			screen.getByRole('region', { name: 'Feeding overview' }),
		);
		expect(overview.getAllByRole('button')[0]).toHaveAccessibleName(
			'Switch to Jo',
		);
		expect(
			overview.getByRole('button', { name: 'Switch to Jo' }),
		).toHaveAccessibleDescription(/Bottle in progress/);
		expect(
			overview.getByRole('button', { name: 'Switch to Ada' }),
		).toHaveAccessibleDescription(/Last fed on/);
		expect(
			overview.getByRole('button', { name: 'Switch to Ben' }),
		).toHaveAccessibleDescription('No feeding yet');

		fireEvent.click(overview.getByRole('button', { name: 'Switch to Jo' }));
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('jo');
		expect(screen.getByTestId('feeding-timer')).toBeVisible();
		expect(
			overview.queryByRole('button', { name: 'Switch to Jo' }),
		).not.toBeInTheDocument();
	});

	it('keeps timing starts, history and the current destination in sync with the URL', () => {
		const store = household();
		seedHistory(store);
		const visit = renderPage(store);
		expect(primaryLink('Feeding')).toHaveAttribute('aria-current', 'page');
		expect(primaryLink('Pumping')).toHaveAttribute(
			'href',
			'/feeding?view=pumping',
		);
		expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
		expect(screen.queryByTestId('start-pump-left')).not.toBeInTheDocument();
		expect(screen.queryByTestId('start-pump-right')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Left Breast' })).toBeVisible();
		expect(screen.getByRole('button', { name: /^Right Breast/ })).toBeVisible();
		expect(screen.getByRole('button', { name: 'Bottle' })).toBeVisible();

		visit(primaryLink('Pumping').getAttribute('href')!);
		expect(primaryLink('Pumping')).toHaveAttribute('aria-current', 'page');
		expect(primaryLink('Feeding')).not.toHaveAttribute('aria-current');
		expect(screen.getByTestId('start-pump-left')).toBeVisible();
		expect(screen.getByTestId('start-pump-right')).toBeVisible();
		expect(
			screen.queryByRole('button', { name: 'Bottle' }),
		).not.toBeInTheDocument();
		expect(screen.getByTestId('pumping-history-entry')).toBeVisible();
		expect(
			screen.queryByTestId('feeding-history-entry'),
		).not.toBeInTheDocument();

		browse('mika');
		expect(primaryLink('Pumping')).toHaveAttribute('aria-current', 'page');
		expect(screen.getByTestId('pumping-history-entry')).toBeVisible();
		visit('/feeding');
		expect(primaryLink('Feeding')).toHaveAttribute('aria-current', 'page');
		expect(primaryLink('Pumping')).not.toHaveAttribute('aria-current');
		expect(
			screen.getByRole('heading', { name: 'Feeding overview' }),
		).toBeVisible();
	});

	it('preserves the date range between destinations but never shows a child event on Pumping', () => {
		const store = household();
		seedHistory(store);
		const visit = renderPage(store);
		const filtered =
			'/feeding?color=red&event=Appointment+for+Ada&from=2026-01-01&to=2026-01-01';
		visit(filtered);
		expect(screen.getByText(/Appointment for Ada/)).toBeVisible();

		const pumpHref = primaryLink('Pumping').getAttribute('href');
		expect(pumpHref).toBe(`${filtered}&view=pumping`);
		visit(pumpHref!);
		expect(
			screen.getByRole('heading', { name: 'Household pumping history' }),
		).toBeVisible();
		expect(screen.getByText('Viewing filtered timeframe')).toBeVisible();
		expect(screen.queryByText(/Appointment for Ada/)).not.toBeInTheDocument();
		expect(screen.getByTestId('pumping-history-entry')).toBeVisible();
		expect(primaryLink('Feeding')).toHaveAttribute('href', filtered);

		fireEvent.click(screen.getByRole('button', { name: 'Select Timeframe' }));
		fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
		const [href] = navigation.replace.mock.lastCall ?? [];
		expect(new URL(href, window.location.href).searchParams.get('view')).toBe(
			'pumping',
		);
		expect(screen.getByRole('link', { name: 'Clear Filter' })).toHaveAttribute(
			'href',
			'/feeding?view=pumping',
		);
	});

	it('adds household pumping without a child picker or feeding-based side default', async () => {
		const store = household();
		// Next breast would be right after this feed, not the household form default.
		store.setRow(TABLE_IDS.FEEDING_SESSIONS, 'ada-feed', {
			breast: 'left',
			endTime: timestamp,
			profileId: 'ada',
			startTime: timestamp,
			type: 'breast',
		});
		navigation.searchParams = new URLSearchParams({ view: 'pumping' });
		renderPage(store);
		fireEvent.click(screen.getByRole('button', { name: 'Add Entry' }));
		const dialog = within(
			screen.getByRole('dialog', { name: 'Add Pumping Entry' }),
		);
		expect(
			dialog.getByText(
				'Pumping entries are shared by the household, not linked to any child.',
			),
		).toBeVisible();
		expect(
			dialog.queryByRole('radio', { name: 'Ada' }),
		).not.toBeInTheDocument();
		expect(
			dialog.queryByRole('radio', { name: 'Mika' }),
		).not.toBeInTheDocument();
		expect(dialog.getByTestId('pump-left-radio')).toBeChecked();
		fireEvent.click(dialog.getByTestId('pump-right-radio'));
		fireEvent.change(dialog.getByTestId('pump-amount'), {
			target: { value: '75' },
		});
		browse('mika');
		fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

		await waitFor(() =>
			expect(store.getRowIds(TABLE_IDS.PUMPING_SESSIONS)).toHaveLength(1),
		);
		const id = store.getRowIds(TABLE_IDS.PUMPING_SESSIONS)[0];
		const row = store.getRow(TABLE_IDS.PUMPING_SESSIONS, id);
		expect(row).toMatchObject({ amount: 75, side: 'right' });
		expect(row).not.toHaveProperty('profileId');
		expect(screen.getByTestId('pumping-history-entry')).toBeVisible();
	});

	it('keeps pump and selected-child feeding timers controllable on both destinations', () => {
		const store = household();
		const visit = renderPage(store);
		visit('/feeding?view=pumping');
		fireEvent.click(screen.getByTestId('start-pump-left'));
		visit('/feeding');
		expect(screen.getByTestId('pump-timer-left')).toBeVisible();
		expect(screen.getByTestId('start-pump-right')).toBeVisible();
		expect(
			screen.queryByRole('button', { name: /^Left Breast/ }),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: /^Right Breast/ }));
		visit('/feeding?view=pumping');
		expect(screen.getByTestId('pump-timer-left')).toBeVisible();
		expect(screen.queryByTestId('start-pump-right')).not.toBeInTheDocument();
		expect(screen.getByTestId('feeding-timer')).toBeVisible();

		// The selected child's timer stays controllable if tracking is turned off mid-feed.
		act(() => store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding', false));
		visit('/feeding');
		fireEvent.click(screen.getByRole('button', { name: 'End Feeding' }));
		expect(
			store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('ada')),
		).toBe(false);
		expect(
			screen.queryByRole('button', { name: 'Bottle' }),
		).not.toBeInTheDocument();

		browse('mika');
		fireEvent.click(screen.getByRole('button', { name: 'End Pumping' }));
		expect(
			store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId('left')),
		).toBe(false);
		const dialog = within(screen.getByRole('dialog', { name: 'Pumping done' }));
		expect(dialog.getByRole('button', { name: 'Save' })).toBeVisible();
		expect(dialog.queryByText(/Ada|Mika/)).not.toBeInTheDocument();
	});

	it('keeps both pumps and a running bottle on Feeding after returning from Pumping', () => {
		const visit = renderPage(household());
		visit('/feeding?view=pumping');
		fireEvent.click(screen.getByTestId('start-pump-left'));
		fireEvent.click(screen.getByTestId('start-pump-right'));
		visit('/feeding');
		fireEvent.click(screen.getByRole('button', { name: 'Bottle' }));
		expect(
			screen
				.getAllByRole('group')
				.map((group) =>
					group.querySelector('[data-testid]')?.getAttribute('data-testid'),
				),
		).toEqual(['pump-timer-left', 'pump-timer-right', 'feeding-timer']);
	});

	it('does not offer the breast another child is feeding from', () => {
		const store = household();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('mika'), {
			breast: 'left',
			profileId: 'mika',
			sessionId: 'mika-feed',
			startTime: timestamp,
			type: 'breast',
		});
		const visit = renderPage(store);
		expect(
			screen.getByRole('button', { name: /Left Breast\s*Mika is feeding/ }),
		).toBeDisabled();
		visit('/feeding?view=pumping');
		expect(screen.getByTestId('start-pump-left')).toBeDisabled();
		expect(screen.getByTestId('start-pump-right')).toBeEnabled();
	});
});
