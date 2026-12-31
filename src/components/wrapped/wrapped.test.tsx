import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { createStore } from 'tinybase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TinyBaseTestWrapper } from '@/test-utils/tinybase-test-wrapper';
import { getRecap } from './recap';
import { Wrapped } from './wrapped';

const diaper = { containsStool: false, containsUrine: true, profileId: 'a' };
function family() {
	return createStore().setTables({
		diaperChanges: {
			one: { ...diaper, timestamp: '2026-03-19T13:00' },
			three: { ...diaper, timestamp: '2026-07-12T12:00' },
			two: { ...diaper, timestamp: '2026-04-04T08:00' },
		},
		feedingSessions: {
			one: {
				breast: 'left',
				endTime: '2026-04-04T11:10',
				profileId: 'a',
				startTime: '2026-04-04T11:00',
				type: 'breast',
			},
		},
		profiles: { a: { dob: '2025-02-01', name: 'Ada' } },
	});
}
function mount(store = family(), replay = false) {
	return render(
		<StrictMode>
			<TinyBaseTestWrapper store={store}>
				<Wrapped replay={replay} />
			</TinyBaseTestWrapper>
		</StrictMode>,
	);
}
const invitation = () =>
	screen.queryByRole('button', { name: /Play your year/ });
async function open() {
	await userEvent.click(screen.getByRole('button', { name: /Play your year/ }));
	return within(await screen.findByRole('dialog'));
}

describe('Wrapped', () => {
	beforeEach(() => {
		window.localStorage.clear();
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date(2027, 0, 1));
	});
	afterEach(() => {
		vi.useRealTimers();
		window.localStorage.clear();
	});
	it('waits for shared data and offers once per device even when dismissed without playing', async () => {
		const store = createStore();
		const first = mount(store);
		expect(invitation()).toBeNull();
		act(() => {
			store.setTables(family().getTables());
		});
		expect(invitation()).toBeVisible();
		await userEvent.click(
			screen.getByRole('button', { name: 'Dismiss Wrapped' }),
		);
		expect(invitation()).toBeNull();
		first.unmount();
		const again = mount(store);
		expect(invitation()).toBeNull();
		again.unmount();
		mount(store, true);
		expect(invitation()).toBeVisible();
	});
	it('ends the offer at local midnight even if the app stays open', () => {
		vi.useRealTimers();
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2027, 0, 7, 23, 59, 59));
		mount();
		expect(invitation()).toBeVisible();
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(invitation()).toBeNull();
	});
	it('keeps replay in settings for all of 2027, independently of the prompt', () => {
		vi.setSystemTime(new Date(2026, 11, 30));
		const early = mount();
		expect(invitation()).toBeNull();
		early.unmount();
		vi.setSystemTime(new Date(2027, 0, 8));
		const after = mount();
		expect(invitation()).toBeNull();
		after.unmount();
		vi.setSystemTime(new Date(2027, 11, 31, 23, 59, 59));
		const settings = mount(family(), true);
		expect(invitation()).toBeVisible();
		settings.unmount();
		vi.setSystemTime(new Date(2028, 0, 1));
		mount(family(), true);
		expect(invitation()).toBeNull();
	});
	it('stars a single child, reveals real quiz answers and restarts without saving guesses', async () => {
		mount(family(), true);
		const story = await open();
		expect(story.getByText('Ada')).toBeVisible();
		await userEvent.click(story.getByText('Let’s go'));
		expect(story.getByText(/Birthday: February 1/)).toBeVisible();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		expect(story.getByText('Which day looked like this?')).toBeVisible();
		expect(story.getByText(/Breastfeeding × 1/)).toBeVisible();
		await userEvent.click(story.getByText('March 19'));
		expect(story.getByText(/It was April 4/)).toBeVisible();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
		await userEvent.click(story.getByText('April'));
		expect(story.getByText(/Spot on!/)).toBeVisible();
		expect(story.getByText(/April: 2 entries/)).toBeVisible();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		await userEvent.click(story.getByRole('button', { name: 'Play again' }));
		expect(story.getByText('Ada')).toBeVisible();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
		expect(story.getByText(/Take a guess/)).toBeVisible();
		await userEvent.keyboard('{Escape}');
		expect(invitation()).toBeVisible();
	});
	it('distinguishes nursing from bottle feeding for the family and each child', async () => {
		const store = family()
			.delTable('diaperChanges')
			.setRow('profiles', 'b', { name: 'Lou' })
			.setRow('feedingSessions', 'bottle', {
				contents: 'breastMilk',
				endTime: '2026-04-04T15:05',
				profileId: 'b',
				startTime: '2026-04-04T15:00',
				type: 'bottle',
			});
		mount(store);
		const story = await open();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		expect(story.getByRole('heading', { name: /2×\s*Feeding/ })).toBeVisible();
		await userEvent.keyboard('{ArrowRight}{ArrowRight}');
		expect(story.getByText(/On repeat: Breastfeeding × 1/)).toBeVisible();
		await userEvent.keyboard('{ArrowRight}');
		expect(story.getByText(/On repeat: Feeding × 1/)).toBeVisible();
	});
	it('shows the family before the birthday and birth spotlights, with no ambiguous quizzes', async () => {
		const store = family()
			.setRow('profiles', 'b', { dob: '2026-03-19', name: 'Lou' })
			.setRow('diaperChanges', 'four', {
				...diaper,
				profileId: 'b',
				timestamp: '2026-03-19T15:00',
			})
			.delRow('diaperChanges', 'three');
		expect(getRecap(store)?.quiz).toEqual({ day: undefined, month: undefined });
		mount(store);
		const story = await open();
		expect(story.getByText('The whole crew')).toBeVisible();
		const page = story.getByRole('article');
		fireEvent.touchStart(page, { touches: [{ clientX: 200, clientY: 100 }] });
		fireEvent.touchEnd(page, {
			changedTouches: [{ clientX: 80, clientY: 106 }],
		});
		expect(story.getByRole('heading', { name: /Entries/ })).toHaveTextContent(
			/4\s*Entries/,
		);
		await userEvent.keyboard(
			'{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}',
		);
		expect(story.getByText('Ada')).toBeVisible();
		expect(story.getByText(/Birthday: February 1/)).toBeVisible();
		await userEvent.click(story.getByText('Next'));
		expect(story.getByText('Lou')).toBeVisible();
		expect(story.getByText(/Born on March 19/)).toBeVisible();
		await userEvent.click(story.getByText('Next'));
		await userEvent.click(story.getByText('Done'));
		expect(invitation()).toBeNull();
	});
});
