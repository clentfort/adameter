import type { RoomSyncStatus } from './room-sync';
import { logger } from '@/lib/logger';

const SAVE_DEBOUNCE_MS = 1000;
const SAVE_MAX_WAIT_MS = 5000;
const RETRY_BASE_DELAY_MS = 5000;
const RETRY_MAX_DELAY_MS = 10 * 60_000;

type Work = 'merge' | 'save';

interface SchedulerOptions {
	onStatus: (status: RoomSyncStatus) => void;
	signal: AbortSignal;
	sync: (work: Work) => Promise<void>;
}

/** One operation at a time. A merge always includes a save and takes priority over edits. */
export function createSnapshotScheduler({
	onStatus,
	signal,
	sync,
}: SchedulerOptions) {
	let pending: Work | undefined;
	let running = false;
	let failures = 0;
	let firstEdit: number | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function schedule(delay: number) {
		clearTimeout(timer);
		if (!running && !signal.aborted && navigator.onLine) {
			timer = setTimeout(run, delay);
		}
	}

	async function run() {
		if (signal.aborted || !pending || !navigator.onLine || running) return;
		clearTimeout(timer);
		const work = pending;
		pending = undefined;
		firstEdit = undefined;
		running = true;
		onStatus('syncing');
		try {
			await sync(work);
			failures = 0;
		} catch (error) {
			if (signal.aborted) return;
			// Even a failed PUT may have reached the server.
			pending = 'merge';
			failures++;
			logger.warn('[SYNC] Snapshot sync failed, retrying:', error);
		} finally {
			running = false;
		}
		if (signal.aborted) return;
		if (!navigator.onLine) {
			onStatus('offline');
		} else if (failures) {
			onStatus('offline');
			const backoff = Math.min(
				RETRY_MAX_DELAY_MS,
				RETRY_BASE_DELAY_MS * 2 ** (failures - 1),
			);
			schedule(backoff * (0.5 + Math.random() / 2));
		} else if (pending) {
			schedule(0);
		} else {
			onStatus('synced');
		}
	}

	function changed() {
		if (signal.aborted || pending === 'merge') return;
		pending = 'save';
		if (!navigator.onLine || running) return;
		onStatus('syncing');
		const now = Date.now();
		firstEdit ??= now;
		schedule(Math.min(SAVE_DEBOUNCE_MS, firstEdit + SAVE_MAX_WAIT_MS - now));
	}

	function reconnect() {
		if (signal.aborted) return;
		pending = 'merge';
		// Repeated socket opens must not defeat rate limiting.
		if (!failures) void run();
	}

	function online() {
		failures = 0;
		reconnect();
	}

	function offline() {
		clearTimeout(timer);
		onStatus('offline');
	}

	window.addEventListener('online', online, { signal });
	window.addEventListener('offline', offline, { signal });
	signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
	return { changed, reconnect };
}
