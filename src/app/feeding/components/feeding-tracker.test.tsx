import type { BreastFeedingSession } from '@/types/feeding';
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import BreastfeedingTracker from './feeding-tracker';

const TIMER_ROW_ID = 'feeding:ada';

function createStoreWithChild() {
	const store = createTestStore();
	store.setRow(TABLE_IDS.PROFILES, 'ada', {
		name: 'Ada',
		trackDiapers: true,
		trackFeeding: true,
	});
	return store;
}

function setRunningTimer(
	store: ReturnType<typeof createTestStore>,
	breast: 'left' | 'right',
	startTime: string,
) {
	store.setRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID, {
		breast,
		profileId: 'ada',
		sessionId: 'session-1',
		startTime,
		type: 'breast',
	});
}

function renderTracker(
	store: ReturnType<typeof createTestStore>,
	resumableSession?: BreastFeedingSession,
) {
	return render(
		<TinyBaseTestWrapper store={store}>
			<BreastfeedingTracker
				nextBreast="left"
				resumableSession={resumableSession}
			/>
		</TinyBaseTestWrapper>,
	);
}

describe('BreastfeedingTracker', () => {
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it('renders start buttons when no timer is running', () => {
		renderTracker(createStoreWithChild());

		expect(screen.getByText('Left Breast')).toBeInTheDocument();
		expect(screen.getByText('Right Breast')).toBeInTheDocument();
		expect(screen.getByText('Next')).toBeInTheDocument();
	});

	it('starts a timer for the selected child', () => {
		const store = createStoreWithChild();
		renderTracker(store);

		fireEvent.click(screen.getByText('Left Breast'));

		const row = store.getRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID);
		expect(row).toMatchObject({
			breast: 'left',
			profileId: 'ada',
			type: 'breast',
		});
		expect(row.sessionId).toMatch(/^[\w-]{21}$/);
		expect(screen.getByTestId('feeding-timer')).toBeInTheDocument();
	});

	it('saves the session and clears the timer on stop', () => {
		const store = createStoreWithChild();
		const startTime = new Date(Date.now() - 60_000).toISOString();
		setRunningTimer(store, 'left', startTime);
		renderTracker(store);

		fireEvent.click(screen.getByText('End Feeding'));

		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID)).toBe(false);
		expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'session-1')).toMatchObject(
			{ breast: 'left', profileId: 'ada', startTime, type: 'breast' },
		);
		expect(screen.getByText('Next')).toBeInTheDocument();
	});

	it('continues the saved session when resuming', () => {
		const store = createStoreWithChild();
		const session: BreastFeedingSession = {
			breast: 'right',
			endTime: new Date(Date.now() - 60_000).toISOString(),
			id: 'earlier-session',
			startTime: new Date(Date.now() - 600_000).toISOString(),
			type: 'breast',
		};
		renderTracker(store, session);

		fireEvent.click(screen.getByText('Right Breast'));

		expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID)).toMatchObject(
			{
				breast: 'right',
				sessionId: 'earlier-session',
				startTime: session.startTime,
			},
		);
	});

	it('keeps the timer running until a manual entry is saved', async () => {
		const store = createStoreWithChild();
		setRunningTimer(store, 'right', new Date().toISOString());
		renderTracker(store);

		fireEvent.click(screen.getByText('Enter Time Manually'));
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID)).toBe(true);

		fireEvent.change(screen.getByLabelText(/minutes/i), {
			target: { value: '12' },
		});
		fireEvent.click(screen.getByTestId('save-button'));

		await waitFor(() =>
			expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID)).toBe(false),
		);
		const saved = store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'session-1');
		expect(
			new Date(String(saved.endTime)).getTime() -
				new Date(String(saved.startTime)).getTime(),
		).toBe(12 * 60 * 1000);
	});

	it('returns to the start buttons when another device stops the timer', () => {
		const store = createStoreWithChild();
		setRunningTimer(store, 'left', new Date().toISOString());
		renderTracker(store);
		expect(screen.getByText('End Feeding')).toBeInTheDocument();

		act(() => {
			store.delRow(TABLE_IDS.ACTIVE_SESSIONS, TIMER_ROW_ID);
		});

		expect(screen.queryByText('End Feeding')).toBeNull();
	});

	it('updates the elapsed time every second', () => {
		vi.useFakeTimers({ now: new Date('2026-12-08T07:00:00.000Z') });
		const store = createStoreWithChild();
		setRunningTimer(store, 'left', '2026-12-08T06:59:00.000Z');
		renderTracker(store);

		const before = screen.getByTestId('feeding-timer').textContent;
		act(() => {
			vi.advanceTimersByTime(2000);
		});

		expect(screen.getByTestId('feeding-timer').textContent).not.toBe(before);
	});
});
