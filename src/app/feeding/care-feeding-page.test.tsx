import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMergeableStore } from 'tinybase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
	return render(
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
					<CareFeedingPage />
				</TinybaseIndexesProvider>
			</TinyBaseTestWrapper>
		</DataSynchronizationContext.Provider>,
	);
}

function browse(profileId: string) {
	act(() => {
		localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, profileId);
		window.dispatchEvent(
			new StorageEvent('storage', { key: STORAGE_KEYS.SELECTED_PROFILE_ID }),
		);
	});
}

function openTab(name: 'Feeding' | 'Pumping') {
	fireEvent.click(screen.getByRole('tab', { name }));
	return within(screen.getByRole('tabpanel', { name }));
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
		expect(screen.getByText('Feeding tracking is off for Mika.')).toBeVisible();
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

	it('has a keyboard-accessible household tab that shows the date range but not a child event', async () => {
		const store = household();
		seedHistory(store);
		navigation.searchParams = new URLSearchParams({
			color: 'red',
			event: 'Appointment for Ada',
			from: '2026-01-01',
			to: '2026-01-01',
		});
		renderPage(store);
		expect(screen.getByText(/Appointment for Ada/)).toBeVisible();

		const user = userEvent.setup();
		act(() => screen.getByRole('tab', { name: 'Feeding' }).focus());
		await user.keyboard('{ArrowRight}{Enter}');
		const pumping = within(screen.getByRole('tabpanel', { name: 'Pumping' }));
		expect(
			pumping.getByRole('heading', { name: 'Household pumping history' }),
		).toBeVisible();
		expect(pumping.getByText('Viewing filtered timeframe')).toBeVisible();
		expect(pumping.queryByText(/Appointment for Ada/)).not.toBeInTheDocument();
		expect(pumping.getByTestId('pumping-history-entry')).toBeVisible();
		expect(
			pumping.queryByTestId('feeding-history-entry'),
		).not.toBeInTheDocument();

		browse('mika');
		expect(pumping.getByTestId('pumping-history-entry')).toBeVisible();
		expect(
			screen.getByRole('tab', { name: 'Pumping', selected: true }),
		).toBeVisible();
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
		renderPage(store);
		expect(
			screen.getByRole('button', { name: /^Right Breast\s*Next$/ }),
		).toBeVisible();
		const pumping = openTab('Pumping');
		fireEvent.click(pumping.getByRole('button', { name: 'Add Entry' }));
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
		expect(pumping.getByTestId('pumping-history-entry')).toBeVisible();
	});

	it('starts pumping from Feeding and keeps pump and selected-child feeding timers controllable on both tabs', () => {
		const store = household();
		renderPage(store);
		fireEvent.click(screen.getByTestId('start-pump-left'));
		expect(
			screen.queryByRole('button', { name: /^Left Breast/ }),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: /^Right Breast/ }));
		const pumping = openTab('Pumping');
		expect(pumping.getByTestId('pump-timer-left')).toBeVisible();
		expect(pumping.queryByTestId('start-pump-right')).not.toBeInTheDocument();
		expect(pumping.getByTestId('feeding-timer')).toBeVisible();

		// The selected child's timer stays controllable if tracking is turned off mid-feed.
		act(() => store.setCell(TABLE_IDS.PROFILES, 'ada', 'trackFeeding', false));
		const feeding = openTab('Feeding');
		fireEvent.click(feeding.getByRole('button', { name: 'End Feeding' }));
		expect(
			store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('ada')),
		).toBe(false);
		expect(
			feeding.queryByRole('button', { name: 'Bottle' }),
		).not.toBeInTheDocument();

		browse('mika');
		fireEvent.click(feeding.getByRole('button', { name: 'End Pumping' }));
		expect(
			store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId('left')),
		).toBe(false);
		const dialog = within(screen.getByRole('dialog', { name: 'Pumping done' }));
		expect(dialog.getByRole('button', { name: 'Save' })).toBeVisible();
		expect(dialog.queryByText(/Ada|Mika/)).not.toBeInTheDocument();
	});
});
