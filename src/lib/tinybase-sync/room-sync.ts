import type { MergeableStore } from 'tinybase';
import type { Synchronizer } from 'tinybase/synchronizers';
import type { JoinStrategy } from '@/contexts/data-synchronization-context';
import PartySocket from 'partysocket';
import {
	createEncryptedPartyKitSynchronizer,
	getEncryptionKey,
	getStoreUrl,
	hashRoomId,
	loadServerSnapshot,
	saveServerSnapshot,
} from 'tinybase-synchronizer-partykit-client-encrypted';
import { logger } from '@/lib/logger';
import { PARTYKIT_HOST } from '@/lib/partykit-host';
import { TINYBASE_PARTYKIT_PARTY } from '@/lib/tinybase-sync/constants';
import { createSnapshotScheduler } from './snapshot-scheduler';

const SOCKET_MAX_RECONNECTION_DELAY_MS = 60_000;

export type RoomSyncStatus = 'offline' | 'synced' | 'syncing';

export interface StartRoomSyncOptions {
	joinStrategy: JoinStrategy;
	onJoinStrategyApplied: () => void;
	onStatusChange?: (status: RoomSyncStatus) => void;
	prepareMergedSnapshot: () => Promise<void>;
	room: string;
	store: MergeableStore;
}

function getErrorMessage(error: unknown): string {
	if (typeof error === 'string') {
		return error;
	}
	if (error instanceof Error) {
		return error.message;
	}
	return String(error);
}

function isExpectedSynchronizerTimeout(error: unknown): boolean {
	const message = getErrorMessage(error);
	return message.startsWith('No response from');
}

/**
 * Syncs the local store with a room in the background.
 *
 * The local store is the source of truth and stays usable at all times. The
 * relay is used opportunistically: real-time sync with online peers over a
 * WebSocket, and an encrypted snapshot for peers that are not online at the
 * same time. Snapshot requests run only when the local content changed or
 * after a reconnect, and back off while the relay is unreachable.
 */
export function startRoomSync({
	joinStrategy,
	onJoinStrategyApplied,
	onStatusChange,
	prepareMergedSnapshot,
	room,
	store,
}: StartRoomSyncOptions): () => void {
	const controller = new AbortController();
	const { signal } = controller;
	let synchronizer: Synchronizer | undefined;
	let connection: PartySocket | undefined;
	let status: RoomSyncStatus | undefined;

	let pendingClear = joinStrategy === 'clear';

	const setStatus = (nextStatus: RoomSyncStatus) => {
		if (signal.aborted || status === nextStatus) return;
		status = nextStatus;
		onStatusChange?.(nextStatus);
	};

	if (!pendingClear) onJoinStrategyApplied();

	setStatus(navigator.onLine ? 'syncing' : 'offline');

	const connectRoomSync = async () => {
		const [hashedRoomId, roomEncryptionKey] = await Promise.all([
			hashRoomId(room),
			getEncryptionKey(room),
		]);
		if (signal.aborted) return;

		connection = new PartySocket({
			host: PARTYKIT_HOST,
			maxReconnectionDelay: SOCKET_MAX_RECONNECTION_DELAY_MS,
			party: TINYBASE_PARTYKIT_PARTY,
			room: hashedRoomId,
		});
		const socket = connection;
		const storeUrl = getStoreUrl(socket);
		const startPeers = () => {
			void connectPeers(socket, roomEncryptionKey).catch(handleConnectionError);
		};
		const snapshots = createSnapshotScheduler({
			onStatus: setStatus,
			signal,
			sync: async (work) => {
				if (work === 'merge') {
					const loaded = await loadServerSnapshot(
						store,
						storeUrl,
						roomEncryptionKey,
						{ replace: pendingClear, signal },
					);
					if (signal.aborted) return;
					if (loaded) await prepareMergedSnapshot();
					if (signal.aborted) return;
					if (pendingClear) {
						pendingClear = false;
						onJoinStrategyApplied();
						startPeers();
					}
				}
				await saveServerSnapshot(store, storeUrl, roomEncryptionKey, {
					prepareMergedSnapshot,
					signal,
				});
			},
		});
		const listener = store.addDidFinishTransactionListener(() => {
			const [tables, values] = store.getTransactionChanges();
			if (Object.keys(tables).length || Object.keys(values).length) {
				snapshots.changed();
			}
		});
		let hasOpened = false;
		const handleOpen = () => {
			if (hasOpened) snapshots.reconnect();
			hasOpened = true;
		};
		socket.addEventListener('open', handleOpen);
		signal.addEventListener(
			'abort',
			() => {
				store.delListener(listener);
				socket.removeEventListener('open', handleOpen);
			},
			{ once: true },
		);
		// Never send the previous room's data to peers during a clear join.
		if (!pendingClear) startPeers();
		snapshots.reconnect();
	};

	const connectPeers = async (
		connection: PartySocket,
		roomEncryptionKey: CryptoKey,
	) => {
		// Real-time sync with online peers. It is independent of the snapshot:
		// peers can exchange changes even when snapshot requests fail.
		let lastPeerWaitLogTimestamp = 0;
		const roomSynchronizer = await createEncryptedPartyKitSynchronizer(
			store,
			connection,
			roomEncryptionKey,
			(error: unknown) => {
				if (isExpectedSynchronizerTimeout(error)) {
					const now = Date.now();
					if (now - lastPeerWaitLogTimestamp >= 30_000) {
						logger.info('Synchronizer waiting for peers:', error);
						lastPeerWaitLogTimestamp = now;
					}
					return;
				}
				logger.error('Synchronizer error:', error);
			},
			signal,
		);

		if (signal.aborted) {
			await roomSynchronizer.destroy();
			return;
		}
		synchronizer = roomSynchronizer;

		void synchronizer.startSync().catch((error: unknown) => {
			logger.error('Failed to start synchronizer:', error);
		});
	};

	const handleConnectionError = (error: unknown) => {
		logger.error('[SYNC] Failed to connect room sync:', error);
		setStatus('offline');
	};
	void connectRoomSync().catch(handleConnectionError);

	return () => {
		controller.abort();
		if (synchronizer) {
			void synchronizer.destroy();
			return;
		}
		connection?.close();
	};
}
