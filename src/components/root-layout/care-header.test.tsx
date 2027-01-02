import type { ComponentPropsWithoutRef } from 'react';
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_SELECTED_PROFILE_ID,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import {
	getFeedingTimerRowId,
	getPumpTimerRowId,
} from '@/types/active-session';
import CareHeader from './care-header';

const navigation = vi.hoisted(() => ({
	go: vi.fn(),
	params: new URLSearchParams('view=pumping&from=2026-01-01'),
}));
vi.mock('next/navigation', () => ({
	usePathname: () => '/feeding',
	useSearchParams: () => navigation.params,
}));
vi.mock('next/link', () => ({
	default: function MockLink({
		href,
		onNavigate,
		prefetch: _prefetch,
		...props
	}: ComponentPropsWithoutRef<'a'> & {
		onNavigate?: (event: { preventDefault: () => void }) => void;
		prefetch?: boolean;
	}) {
		return (
			<a
				{...props}
				href={href}
				onClick={(event) => {
					event.preventDefault();
					let cancelled = false;
					onNavigate?.({
						preventDefault: () => {
							cancelled = true;
						},
					});
					if (!cancelled) navigation.go(href);
				}}
			/>
		);
	},
}));

const startTime = '2026-01-01T10:00:00Z';

function renderHeader(selectedId = 'ada') {
	const store = createTestStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', { name: 'Ada' });
	store.setRow(TABLE_IDS.PROFILES, 'mika', {
		name: 'Mika',
		trackFeeding: false,
	});
	store.setValue(STORE_VALUE_SELECTED_PROFILE_ID, selectedId);
	render(
		<TinyBaseTestWrapper store={store}>
			<CareHeader />
		</TinyBaseTestWrapper>,
	);
	return store;
}

function startBottle(
	store: ReturnType<typeof createTestStore>,
	profileId: string,
) {
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId(profileId), {
		contents: 'formula',
		profileId,
		sessionId: `bottle-${profileId}`,
		startTime,
		type: 'bottle',
	});
}

function active() {
	return within(screen.getByTestId('care-activity'));
}

afterEach(() => {
	cleanup();
	localStorage.clear();
	navigation.go.mockReset();
	vi.useRealTimers();
});

describe('CareHeader', () => {
	it('shows only last events when both kinds are tracked, or the last change and counts without feeding', () => {
		const store = renderHeader();
		act(() => {
			store.setRow(TABLE_IDS.DIAPER_CHANGES, 'one', {
				containsStool: true,
				containsUrine: true,
				profileId: 'mika',
				timestamp: new Date().toISOString(),
			});
			store.setRow(TABLE_IDS.DIAPER_CHANGES, 'two', {
				containsStool: false,
				containsUrine: true,
				profileId: 'mika',
				timestamp: new Date().toISOString(),
			});
		});
		const signals = within(screen.getByTestId('care-last-entries'));
		expect(signals.getByText('No feeding yet')).toBeVisible();
		expect(signals.getByText('No diaper yet')).toBeVisible();
		expect(signals.queryByText('Diapers Today')).not.toBeInTheDocument();
		act(() => {
			localStorage.setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, 'mika');
			window.dispatchEvent(
				new StorageEvent('storage', { key: STORAGE_KEYS.SELECTED_PROFILE_ID }),
			);
		});
		expect(signals.queryByText('No feeding yet')).not.toBeInTheDocument();
		expect(signals.queryByText('No diaper yet')).not.toBeInTheDocument();
		expect(signals.getByText('Diapers Today')).toBeVisible();
		expect(signals.getByText('2 with urine, 1 with stool')).toBeInTheDocument();
	});

	it('keeps the recap after the live timer and switches to its child before navigating', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T10:02:09Z'));
		const store = renderHeader('mika');
		const shelf = screen.getByRole('region', { name: 'Care overview' });
		const diaperCard = within(shelf).getByText('Diapers Today');
		act(() => startBottle(store, 'ada'));
		expect(shelf).toBe(screen.getByTestId('care-activity'));
		expect(active().getByText('Diapers Today')).toBe(diaperCard);
		const link = active().getByRole('link', { name: 'Ada Bottle 02:09' });
		expect(active().getByText('No diaper yet')).toBeInTheDocument();
		expect(active().getByText('Diapers Today')).toBeInTheDocument();
		expect(link).toHaveAttribute('href', '/feeding');
		act(() => vi.advanceTimersByTime(1000));
		expect(link).toHaveAccessibleName('Ada Bottle 02:10');
		navigation.go.mockImplementation(() => {
			expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe(
				'ada',
			);
		});
		fireEvent.click(link);
		expect(navigation.go).toHaveBeenCalledWith('/feeding');
		expect(screen.getByRole('button', { name: 'Ada' })).toBeVisible();
		act(() =>
			store.delRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('ada')),
		);
		expect(screen.queryByTestId('care-activity')).not.toBeInTheDocument();
		expect(screen.getByTestId('care-last-entries')).toBeVisible();
	});

	it('groups pump sides in one household link without switching the child', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T10:02:09Z'));
		const store = renderHeader('mika');
		act(() => {
			store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId('left'), {
				sessionId: 'left',
				side: 'left',
				startTime,
			});
			store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId('right'), {
				sessionId: 'right',
				side: 'right',
				startTime: '2026-01-01T10:01:00Z',
			});
		});
		const links = active().getAllByRole('link');
		expect(links).toHaveLength(1);
		expect(links[0]).toHaveAccessibleName('Pumping Left 02:09 Right 01:09');
		expect(links[0]).toHaveAttribute('href', '/feeding?view=pumping');
		fireEvent.click(links[0]);
		expect(navigation.go).toHaveBeenCalledWith('/feeding?view=pumping');
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('mika');
	});

	it('does not navigate to a child deleted before its timer link activates', () => {
		const store = renderHeader('mika');
		act(() => startBottle(store, 'ada'));
		const link = active().getByRole('link', { name: /^Ada Bottle/ });
		act(() => {
			store.delRow(TABLE_IDS.PROFILES, 'ada');
			fireEvent.click(link);
		});
		expect(navigation.go).not.toHaveBeenCalled();
		expect(localStorage.getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('mika');
	});

	it('keeps all five timers in the shelf and puts the selected child first', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T10:02:09Z'));
		const store = renderHeader('mika');
		act(() => {
			for (const [id, name] of [
				['cora', 'Cora'],
				['eli', 'Eli'],
				['bea', 'Bea'],
			]) {
				store.setRow(TABLE_IDS.PROFILES, id, { name });
				startBottle(store, id);
			}
			startBottle(store, 'ada');
			store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getFeedingTimerRowId('mika'), {
				breast: 'right',
				sessionId: 'mika-breast',
				startTime,
				type: 'breast',
			});
		});
		const activity = active();
		expect(activity.getAllByRole('link')).toEqual([
			activity.getByRole('link', { name: /^Mika Right Breast/ }),
			activity.getByRole('link', { name: /^Ada Bottle/ }),
			activity.getByRole('link', { name: /^Bea Bottle/ }),
			activity.getByRole('link', { name: /^Cora Bottle/ }),
			activity.getByRole('link', { name: /^Eli Bottle/ }),
		]);
		fireEvent.click(activity.getByRole('link', { name: /^Eli Bottle/ }));
		expect(navigation.go).toHaveBeenCalledWith('/feeding');
		expect(screen.getByRole('button', { name: 'Eli' })).toBeVisible();
		expect(activity.getAllByRole('link')[0]).toHaveAccessibleName(
			/^Eli Bottle/,
		);

		act(() => store.delRow(TABLE_IDS.PROFILES, 'cora'));
		expect(activity.getAllByRole('link')).toHaveLength(4);
		expect(
			activity.queryByRole('link', { name: /^Cora Bottle/ }),
		).not.toBeInTheDocument();
	});
});
