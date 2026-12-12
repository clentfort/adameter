import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSnapshotScheduler } from './snapshot-scheduler';

describe('snapshot scheduling', () => {
	let controller: AbortController;
	beforeEach(() => {
		vi.useFakeTimers();
		controller = new AbortController();
	});
	afterEach(() => {
		controller.abort();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	function setup() {
		const sync = vi.fn(async (_work: 'merge' | 'save') => {});
		const onStatus = vi.fn();
		const scheduler = createSnapshotScheduler({
			onStatus,
			signal: controller.signal,
			sync,
		});
		return { ...scheduler, onStatus, sync };
	}

	it('caps the debounce at five seconds under continuous edits', async () => {
		const { changed, sync } = setup();
		for (let i = 0; i < 10; i++) {
			changed();
			expect(sync).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(500);
		}
		expect(sync).toHaveBeenCalledExactlyOnceWith('save');
	});

	it('merges once after a reconnect during an in-flight save', async () => {
		const { changed, onStatus, reconnect, sync } = setup();
		let finish!: () => void;
		sync.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		changed();
		await vi.advanceTimersByTimeAsync(1000);
		changed();
		reconnect();
		changed();
		await vi.advanceTimersByTimeAsync(5000);
		expect(sync).toHaveBeenCalledExactlyOnceWith('save');
		expect(onStatus).not.toHaveBeenCalledWith('synced');
		finish();
		await vi.advanceTimersByTimeAsync(1);
		expect(sync.mock.calls).toEqual([['save'], ['merge']]);
		expect(onStatus).toHaveBeenLastCalledWith('synced');
	});

	it('keeps the retry deadline through edits and repeated socket opens', async () => {
		const { changed, reconnect, sync } = setup();
		vi.spyOn(Math, 'random').mockReturnValue(0);
		sync.mockRejectedValueOnce(new Error('rate limited'));
		reconnect();
		await vi.advanceTimersByTimeAsync(1000);
		reconnect();
		changed();
		await vi.advanceTimersByTimeAsync(1499);
		expect(sync).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(1);
		expect(sync.mock.calls).toEqual([['merge'], ['merge']]);
	});

	it('does not upload or reconnect after leaving the room', async () => {
		const { changed, sync } = setup();
		changed();
		controller.abort();
		window.dispatchEvent(new Event('online'));
		await vi.runAllTimersAsync();
		expect(sync).not.toHaveBeenCalled();
	});
});
