import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { createDiaperChange } from '@/test-utils/factories/diaper-change';
import { createFeedingSession } from '@/test-utils/factories/feeding-session';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import StatisticsPage from './page';

function card(title: string) {
	const container = screen
		.getByText(title, { exact: true })
		.closest<HTMLElement>('[data-testid="stats-card"]');
	if (!container) throw new Error(`Missing card: ${title}`);
	return within(container);
}

const fewestFeeding = 'Fewest feedings in a day';
const mostFeeding = 'Most feedings in a day';
const fewestDiapers = 'Fewest diaper changes in a day';
const mostDiapers = 'Most diaper changes in a day';

function setup() {
	const store = createTestStore();
	store.setRow(TABLE_IDS.PROFILES, 'child', {
		dob: '2024-01-10',
		name: 'Robin',
	});
	store.setRow(TABLE_IDS.PROFILES, 'other-child', { name: 'Alex' });

	for (const [day, count, durationInSeconds] of [
		['2024-01-10', 1, 120],
		['2025-01-10', 2, 300],
		['2025-01-12', 4, 600],
		['2025-01-13', 1, 180],
		['2025-01-14', 3, 900],
	] as const) {
		for (let index = 0; index < count; index++) {
			const time = `${day}T1${index}:00:00Z`;
			const { id, ...session } = createFeedingSession({
				durationInSeconds,
				profileId: 'child',
				startTime: time,
			});
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, id, session);
			const { id: changeId, ...change } = createDiaperChange({
				profileId: 'child',
				timestamp: time,
			});
			store.setRow(TABLE_IDS.DIAPER_CHANGES, changeId, change);
		}
	}

	const event = {
		endDate: '2025-01-13T21:00:00Z',
		profileId: 'child',
		startDate: '2025-01-12T08:00:00Z',
		title: 'Care break',
		type: 'period',
	};
	store.setRow(TABLE_IDS.EVENTS, 'event', event);
	store.setRow(TABLE_IDS.EVENTS, 'other-event', {
		...event,
		excludeFromRecords: true,
		profileId: 'other-child',
	});
	render(
		<TinyBaseTestWrapper store={store}>
			<StatisticsPage />
		</TinyBaseTestWrapper>,
	);
	return store;
}

function expectDate(title: string, date: string) {
	expect(card(title).getByText(date)).toBeVisible();
}

function expectRegularStats() {
	expect(
		card('Total Feedings').getByText('10', { selector: '.text-2xl' }),
	).toBeVisible();
	expect(
		card('Total Changes').getByText('10', { selector: '.text-2xl' }),
	).toBeVisible();
	expect(
		card('Avg Changes / Day').getByText('2.0', { selector: '.text-2xl' }),
	).toBeVisible();
}

describe('Statistics', () => {
	beforeEach(() => {
		localStorage.clear();
		vi.setSystemTime(new Date('2025-01-16T12:00:00Z'));
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				disconnect() {}
				observe() {}
			},
		);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('does not let today change the feedings-per-day average in the default window', () => {
		const store = setup();
		const { id, ...session } = createFeedingSession({
			profileId: 'child',
			startTime: '2025-01-16T08:00:00Z',
		});
		act(() => {
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, id, session);
		});

		expect(screen.getByText('Today not included')).toBeVisible();
		expect(
			card('Feedings Per Day').getByText('2.5', { selector: '.text-2xl' }),
		).toBeVisible();
		expectRegularStats();
	});

	it('includes newly synced entries when All Data stays open during the day', async () => {
		const store = setup();
		const user = userEvent.setup();
		await user.click(screen.getByRole('combobox'));
		await user.click(screen.getByRole('option', { name: 'All Data' }));
		expect(
			card('Total Feedings').getByText('11', { selector: '.text-2xl' }),
		).toBeVisible();

		vi.setSystemTime(new Date('2025-01-16T13:30:00Z'));
		const { id, ...session } = createFeedingSession({
			profileId: 'child',
			startTime: '2025-01-16T13:15:00Z',
		});
		act(() => {
			store.setRow(TABLE_IDS.FEEDING_SESSIONS, id, session);
		});
		expect(
			card('Total Feedings').getByText('12', { selector: '.text-2xl' }),
		).toBeVisible();
	});

	it('automatically skips only the actual date of birth for minimum daily records', () => {
		const store = setup();
		for (const title of [
			fewestFeeding,
			fewestDiapers,
			'Shortest feeding day',
		]) {
			expectDate(title, 'Jan 13, 2025');
		}
		for (const title of [mostFeeding, mostDiapers]) {
			expectDate(title, 'Jan 12, 2025');
		}
		// Check that the minima would otherwise pick the actual date of birth.
		act(() => {
			store.delCell(TABLE_IDS.PROFILES, 'child', 'dob');
		});
		for (const title of [
			fewestFeeding,
			fewestDiapers,
			'Shortest feeding day',
		]) {
			expectDate(title, 'Jan 10, 2024');
		}
	});

	it('applies marked events to records only, includes both ends of a period, and restores them on unchecking', () => {
		const store = setup();
		expectRegularStats();

		act(() => {
			store.setCell(TABLE_IDS.EVENTS, 'event', 'excludeFromRecords', true);
		});
		for (const title of [
			fewestFeeding,
			fewestDiapers,
			'Shortest feeding day',
		]) {
			// The child's birthday a year later is not automatically excluded.
			expectDate(title, 'Jan 10, 2025');
		}
		for (const title of [mostFeeding, mostDiapers]) {
			expectDate(title, 'Jan 14, 2025');
		}
		expectRegularStats();
		expect(store.getRowCount(TABLE_IDS.FEEDING_SESSIONS)).toBe(11);
		expect(store.getRowCount(TABLE_IDS.DIAPER_CHANGES)).toBe(11);

		act(() => {
			store.setCell(TABLE_IDS.EVENTS, 'event', 'excludeFromRecords', false);
		});
		expectDate(mostFeeding, 'Jan 12, 2025');
		expectDate(fewestDiapers, 'Jan 13, 2025');
	});
});
