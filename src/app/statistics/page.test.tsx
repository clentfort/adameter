import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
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
		.closest('[data-testid="stats-card"]');
	if (!container) throw new Error(`Missing card: ${title}`);
	return within(container as HTMLElement);
}

function setup() {
	const user = userEvent.setup();
	const store = createTestStore();
	store.setRow(TABLE_IDS.PROFILES, 'child-one', {
		dob: '2025-01-03',
		name: 'Robin',
	});
	store.setRow(TABLE_IDS.PROFILES, 'child-two', { name: 'Alex' });
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'product', {
		isReusable: false,
		name: 'Diaper',
		profileId: 'child-one',
	});
	store.setRow(TABLE_IDS.DIAPER_PURCHASES, 'purchase', {
		diaperCount: 20,
		diaperProductId: 'product',
		profileId: 'child-one',
		purchaseDate: '2025-01-02',
		totalPrice: 10,
	});

	for (const [profileId, durationInSeconds, startTime] of [
		['child-one', 180, '2025-01-03T22:45:00Z'],
		['child-one', 240, '2025-01-03T23:30:00Z'],
		['child-one', 600, '2025-01-04T08:00:00Z'],
		['child-one', 900, '2025-01-04T12:00:00Z'],
		['child-one', 1200, '2025-01-04T16:00:00Z'],
		['child-one', 600, '2024-12-30T10:00:00Z'],
		['child-one', 900, '2024-12-30T13:00:00Z'],
		['child-one', 1500, '2024-12-30T16:00:00Z'],
		['child-one', 1200, '2024-12-30T18:00:00Z'],
		['child-two', 300, '2025-01-03T08:00:00Z'],
	] as const) {
		const { id, ...session } = createFeedingSession({
			durationInSeconds,
			profileId,
			startTime,
		});
		store.setRow(TABLE_IDS.FEEDING_SESSIONS, id, session);
	}

	// No entries on Jan 4 and Jan 5: not zero real-world changes.
	for (const timestamp of [
		'2025-01-03T10:00:00Z',
		'2025-01-06T08:00:00Z',
		'2025-01-06T09:00:00Z',
	]) {
		const { id, ...change } = createDiaperChange({
			diaperProductId: 'product',
			pottyUrine: true,
			profileId: 'child-one',
			timestamp,
		});
		store.setRow(TABLE_IDS.DIAPER_CHANGES, id, change);
	}

	let selectProfile: ReturnType<typeof useSelectedProfileId>[1];
	function Fixture() {
		[, selectProfile] = useSelectedProfileId();
		return <StatisticsPage />;
	}

	render(
		<TinyBaseTestWrapper store={store}>
			<Fixture />
		</TinyBaseTestWrapper>,
	);
	return {
		selectProfile: (id: string) => act(() => selectProfile(id)),
		store,
		user,
	};
}

describe('Statistics date exclusions', () => {
	beforeEach(() => {
		localStorage.clear();
		vi.setSystemTime(new Date('2025-01-07T12:00:00Z'));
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

	it('excludes the birthday from feeding records for this child only and restores it on request', async () => {
		const { selectProfile, store, user } = setup();
		const birthDate = 'Jan 3, 2025';
		expect(card('Total Feedings').getAllByText('↑25%').length).toBeGreaterThan(
			0,
		);
		expect(card('Fewest feedings in a day').getByText(birthDate)).toBeVisible();
		expect(card('Shortest feeding day').getByText(birthDate)).toBeVisible();
		await user.click(screen.getByRole('button', { name: 'Exclude days' }));
		const dialog = within(screen.getByRole('dialog'));
		await user.click(dialog.getByRole('button', { name: 'Use date of birth' }));
		await user.selectOptions(dialog.getByLabelText('Exclude from'), 'feeding');
		await user.click(dialog.getByRole('button', { name: 'Save exclusion' }));
		expect(dialog.getByText(birthDate)).toBeVisible();
		await user.keyboard('{Escape}');

		expect(
			card('Fewest feedings in a day').getByText('Jan 4, 2025'),
		).toBeVisible();
		expect(card('Shortest feeding day').getByText('Jan 4, 2025')).toBeVisible();
		expect(
			card('Fewest diaper changes in a day').getByText(birthDate),
		).toBeVisible();
		expect(store.getRowCount(TABLE_IDS.FEEDING_SESSIONS)).toBe(10);
		expect(
			card('Total Feedings').queryByText(/[↑↓]\d+%/),
		).not.toBeInTheDocument();

		selectProfile('child-two');
		expect(card('Shortest feeding day').getByText(birthDate)).toBeVisible();
		expect(screen.queryByText('Excluded periods: 1')).not.toBeInTheDocument();

		selectProfile('child-one');
		await user.click(screen.getByRole('button', { name: 'Exclude days' }));
		await user.click(screen.getByRole('button', { name: 'Include again' }));
		await user.keyboard('{Escape}');
		expect(card('Shortest feeding day').getByText(birthDate)).toBeVisible();
	});

	it('validates an inclusive diaper-only range and removes undocumented days from the daily average', async () => {
		const { user } = setup();
		expect(
			card('Avg Changes / Day').getByText('0.8', { selector: '.text-2xl' }),
		).toBeVisible();
		await user.click(screen.getByRole('button', { name: 'Exclude days' }));
		const dialog = within(screen.getByRole('dialog'));
		fireEvent.change(dialog.getByLabelText('First day'), {
			target: { value: '2025-01-04' },
		});
		fireEvent.change(dialog.getByLabelText('Last day (optional)'), {
			target: { value: '2025-01-03' },
		});
		await user.selectOptions(dialog.getByLabelText('Exclude from'), 'diaper');
		await user.click(dialog.getByRole('button', { name: 'Save exclusion' }));
		expect(dialog.getByRole('alert')).toHaveTextContent(
			'Choose a last day on or after the first day.',
		);

		fireEvent.change(dialog.getByLabelText('Last day (optional)'), {
			target: { value: '2025-01-05' },
		});
		await user.click(dialog.getByRole('button', { name: 'Save exclusion' }));
		await user.keyboard('{Escape}');
		expect(
			card('Avg Changes / Day').getByText('1.5', { selector: '.text-2xl' }),
		).toBeVisible();
		expect(card('Potty Success').getByText('1.5')).toBeVisible();
		expect(card('Diaper Costs').getByText('£0.75')).toBeVisible();
		expect(
			card('Avg Time Between').getByText('1 h', { selector: '.text-2xl' }),
		).toBeVisible();
		expect(
			card('Total Feedings').getByText('5', { selector: '.text-2xl' }),
		).toBeVisible();
	});
});
