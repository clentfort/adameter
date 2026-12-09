import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { PUMP_TIMER_ROW_ID } from '@/types/active-session';
import { usePumpTimer } from '../hooks/use-pump-timer';
import FeedingTracker from './feeding-tracker';
import PumpingTracker from './pumping-tracker';

function Harness() {
	const [timer, dispatch] = usePumpTimer();
	return (
		<PumpingTracker
			dispatch={dispatch}
			pump={timer.status === 'running' ? timer.pump : undefined}
		/>
	);
}

function createStore() {
	const store = createTestStore();
	store.setValue(STORE_VALUE_UNIT_SYSTEM, 'metric');
	store.setRow(TABLE_IDS.PROFILES, 'ada', {
		name: 'Ada',
		trackDiapers: true,
		trackFeeding: true,
	});
	return store;
}

function renderWithStore(
	store: ReturnType<typeof createTestStore>,
	children: React.ReactNode,
) {
	return render(
		<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>,
	);
}

const START_TIME = '2026-12-09T07:00:00.000Z';

describe('PumpingTracker', () => {
	afterEach(() => {
		cleanup();
	});

	it('saves the session on stop and adds the amounts pumped', async () => {
		const store = createStore();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID, {
			sessionId: 'pump-1',
			side: 'both',
			startTime: START_TIME,
		});
		renderWithStore(store, <Harness />);

		fireEvent.click(screen.getByText('End Pumping'));

		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID)).toBe(
			false,
		);
		const saved = store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1');
		expect(saved).toMatchObject({ side: 'both', startTime: START_TIME });
		expect(saved.profileId).toBeUndefined();

		fireEvent.change(screen.getByTestId('pump-amount-left'), {
			target: { value: '60' },
		});
		fireEvent.change(screen.getByTestId('pump-amount-right'), {
			target: { value: '70' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() =>
			expect(store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1')).toMatchObject({
				amountLeft: 60,
				amountRight: 70,
				side: 'both',
			}),
		);
		await waitFor(() => expect(screen.queryByText('Pumping done')).toBeNull());
	});

	it('only asks for the amount of the side that was pumped', () => {
		const store = createStore();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID, {
			sessionId: 'pump-1',
			side: 'left',
			startTime: START_TIME,
		});
		renderWithStore(store, <Harness />);

		fireEvent.click(screen.getByText('End Pumping'));

		expect(screen.getByTestId('pump-amount-left')).toBeInTheDocument();
		expect(screen.queryByTestId('pump-amount-right')).toBeNull();
	});

	it('keeps the timer running until a manual entry is saved', async () => {
		const store = createStore();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID, {
			sessionId: 'pump-1',
			side: 'right',
			startTime: START_TIME,
		});
		renderWithStore(store, <Harness />);

		fireEvent.click(screen.getByText('Enter Time Manually'));
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID)).toBe(
			true,
		);

		fireEvent.change(screen.getByLabelText('Duration (minutes)'), {
			target: { value: '15' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() =>
			expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, PUMP_TIMER_ROW_ID)).toBe(
				false,
			),
		);
		const saved = store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1');
		expect(saved.side).toBe('right');
		expect(
			Date.parse(saved.endTime as string) -
				Date.parse(saved.startTime as string),
		).toBe(15 * 60_000);
	});
});

describe('FeedingTracker while pumping', () => {
	afterEach(() => {
		cleanup();
	});

	it('offers to start pumping', () => {
		const onStartPump = vi.fn();
		renderWithStore(
			createStore(),
			<FeedingTracker nextBreast="left" onStartPump={onStartPump} />,
		);

		fireEvent.click(screen.getByTestId('start-pump-button'));

		expect(onStartPump).toHaveBeenCalled();
	});

	it('hides the breast that is being pumped', () => {
		renderWithStore(
			createStore(),
			<FeedingTracker nextBreast="left" pumpingSide="left" />,
		);

		expect(screen.queryByText('Left Breast')).toBeNull();
		expect(screen.getByText('Right Breast')).toBeInTheDocument();
		expect(screen.queryByTestId('start-pump-button')).toBeNull();
	});

	it('hides both breasts while pumping both sides', () => {
		renderWithStore(
			createStore(),
			<FeedingTracker nextBreast="left" pumpingSide="both" />,
		);

		expect(screen.queryByText('Left Breast')).toBeNull();
		expect(screen.queryByText('Right Breast')).toBeNull();
		expect(screen.getByText('Bottle')).toBeInTheDocument();
	});
});
