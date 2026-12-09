import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
	STORE_VALUE_UNIT_SYSTEM,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { getPumpTimerRowId } from '@/types/active-session';
import FeedingTracker from './feeding-tracker';

const START_TIME = '2026-12-09T07:00:00.000Z';
const LEFT_PUMP = getPumpTimerRowId('left');
const RIGHT_PUMP = getPumpTimerRowId('right');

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

function renderTracker(store: ReturnType<typeof createTestStore>) {
	return render(
		<TinyBaseTestWrapper store={store}>
			<FeedingTracker nextBreast="left" />
		</TinyBaseTestWrapper>,
	);
}

function setRunningPump(
	store: ReturnType<typeof createTestStore>,
	side: 'left' | 'right',
) {
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, getPumpTimerRowId(side), {
		sessionId: `pump-${side}`,
		side,
		startTime: START_TIME,
	});
}

describe('FeedingTracker pumping', () => {
	afterEach(() => {
		cleanup();
	});

	it('starts pumping one side without a dialog', () => {
		const store = createStore();
		renderTracker(store);

		fireEvent.click(screen.getByTestId('start-pump-left'));

		expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toMatchObject({
			side: 'left',
		});
		expect(screen.getByTestId('pump-timer-left')).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByText('Left Breast')).toBeNull();
		expect(screen.getByText('Right Breast')).toBeInTheDocument();
	});

	it('pumps both sides with their own timers', () => {
		const store = createStore();
		renderTracker(store);

		fireEvent.click(screen.getByTestId('start-pump-left'));
		fireEvent.click(screen.getByTestId('start-pump-right'));

		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toBe(true);
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, RIGHT_PUMP)).toBe(true);
		expect(screen.getByText('Bottle')).toBeInTheDocument();
	});

	it("doesn't offer to feed from or pump the breast being fed", () => {
		const store = createStore();
		store.setRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:ada', {
			breast: 'right',
			profileId: 'ada',
			sessionId: 'feed-1',
			startTime: START_TIME,
			type: 'breast',
		});
		renderTracker(store);

		expect(screen.queryByTestId('start-pump-right')).toBeNull();
		expect(screen.getByTestId('start-pump-left')).toBeInTheDocument();
		// Only one feed runs at a time, so the other breast only offers pumping.
		expect(screen.queryByText('Left Breast')).toBeNull();
	});

	it('saves the session on stop and adds the amount pumped', async () => {
		const store = createStore();
		setRunningPump(store, 'right');
		renderTracker(store);

		fireEvent.click(screen.getByText('End Pumping'));

		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, RIGHT_PUMP)).toBe(false);
		const saved = store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-right');
		expect(saved).toMatchObject({ side: 'right', startTime: START_TIME });
		expect(saved.profileId).toBeUndefined();

		fireEvent.change(screen.getByTestId('pump-amount'), {
			target: { value: '70' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() =>
			expect(
				store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-right'),
			).toMatchObject({ amount: 70, side: 'right' }),
		);
		await waitFor(() => expect(screen.queryByText('Pumping done')).toBeNull());
	});

	it('stops one side while the other keeps pumping', () => {
		const store = createStore();
		setRunningPump(store, 'left');
		setRunningPump(store, 'right');
		renderTracker(store);

		fireEvent.click(screen.getAllByText('End Pumping')[0]);

		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toBe(false);
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, RIGHT_PUMP)).toBe(true);
	});

	it('keeps the timer running until a manual entry is saved', async () => {
		const store = createStore();
		setRunningPump(store, 'left');
		renderTracker(store);

		fireEvent.click(screen.getByText('Enter Time Manually'));
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toBe(true);

		fireEvent.change(screen.getByLabelText('Duration (minutes)'), {
			target: { value: '15' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() =>
			expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toBe(false),
		);
		const saved = store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-left');
		expect(saved.side).toBe('left');
		expect(
			Date.parse(saved.endTime as string) -
				Date.parse(saved.startTime as string),
		).toBe(15 * 60_000);
	});

	it('resumes a pump stopped a moment ago and keeps its amount', () => {
		const store = createStore();
		store.setRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1', {
			amount: 40,
			endTime: new Date(Date.now() - 2 * 60_000).toISOString(),
			side: 'left',
			startTime: START_TIME,
		});
		renderTracker(store);

		expect(screen.getByText('Resume')).toBeInTheDocument();
		fireEvent.click(screen.getByTestId('start-pump-left'));

		expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP)).toMatchObject({
			sessionId: 'pump-1',
			startTime: START_TIME,
		});

		fireEvent.click(screen.getByText('End Pumping'));

		expect(store.getRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1')).toMatchObject({
			amount: 40,
			side: 'left',
			startTime: START_TIME,
		});
	});

	it("doesn't offer to resume a pump stopped long ago", () => {
		const store = createStore();
		store.setRow(TABLE_IDS.PUMPING_SESSIONS, 'pump-1', {
			endTime: new Date(Date.now() - 10 * 60_000).toISOString(),
			side: 'left',
			startTime: START_TIME,
		});
		renderTracker(store);

		expect(screen.queryByText('Resume')).toBeNull();
		fireEvent.click(screen.getByTestId('start-pump-left'));

		expect(
			store.getCell(TABLE_IDS.ACTIVE_SESSIONS, LEFT_PUMP, 'sessionId'),
		).not.toBe('pump-1');
	});
});
