import type { Store } from 'tinybase';
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { useContext } from 'react';
import { useStore, useTable, useValue } from 'tinybase/ui-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '@/lib/logger';
import { clear, getItem, setItem, STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_PROFILE,
	STORE_VALUE_SELECTED_PROFILE_ID,
	TABLE_IDS,
} from '@/lib/tinybase-sync/constants';
import {
	DataSynchronizationContext,
	DataSynchronizationProvider,
} from './data-synchronization-context';
import { TinybaseProvider } from './tinybase-context';

const mocks = vi.hoisted(() => ({
	createEncryptedPartyKitSynchronizer: vi.fn(),
	createIndexedDbPersister: vi.fn(),
	getEncryptionKey: vi.fn(),
	getStoreUrl: vi.fn(),
	hashRoomId: vi.fn(),
	loadServerSnapshot: vi.fn(),
	partySocketAddEventListener: vi.fn(),
	partySocketClose: vi.fn(),
	partySocketRemoveEventListener: vi.fn(),
	saveServerSnapshot: vi.fn(),
	seedStore: vi.fn(),
}));

vi.mock('partysocket', () => ({
	default: class MockPartySocket {
		partySocketOptions = { host: 'localhost:1999', room: 'test-room' };
		name = 'tinybase';
		readyState = 1; // WebSocket.OPEN
		addEventListener(type: string, listener: () => void) {
			mocks.partySocketAddEventListener(type, listener);
		}
		close() {
			mocks.partySocketClose();
		}
		removeEventListener(type: string, listener: () => void) {
			mocks.partySocketRemoveEventListener(type, listener);
		}
		send() {}
	},
}));

vi.mock('tinybase/persisters/persister-indexed-db', () => ({
	createIndexedDbPersister: mocks.createIndexedDbPersister,
}));

vi.mock('tinybase-synchronizer-partykit-client-encrypted', () => ({
	createEncryptedPartyKitSynchronizer:
		mocks.createEncryptedPartyKitSynchronizer,
	getEncryptionKey: mocks.getEncryptionKey,
	getStoreUrl: mocks.getStoreUrl,
	hashRoomId: mocks.hashRoomId,
	loadServerSnapshot: mocks.loadServerSnapshot,
	saveServerSnapshot: mocks.saveServerSnapshot,
}));

vi.mock('@/lib/seed-data', () => ({
	seedStore: mocks.seedStore,
}));

function RoomSyncProbe() {
	const store = useStore()!;
	const eventTable = useTable(TABLE_IDS.EVENTS, store);
	const profile = useValue(STORE_VALUE_PROFILE);
	const { joinRoom } = useContext(DataSynchronizationContext);

	const eventCount = eventTable ? Object.keys(eventTable).length : 0;
	const hasProfile = typeof profile === 'string' && profile.length > 0;

	return (
		<div>
			<button
				onClick={() => joinRoom('regression-room', 'merge')}
				type="button"
			>
				Create room
			</button>
			<span data-testid="event-count">{eventCount}</span>
			<span data-testid="has-profile">{hasProfile ? 'yes' : 'no'}</span>
		</div>
	);
}

describe('TinybaseProvider room sync', () => {
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	beforeEach(() => {
		clear();
		mocks.createEncryptedPartyKitSynchronizer.mockReset();
		mocks.createIndexedDbPersister.mockReset();
		mocks.getEncryptionKey.mockReset();
		mocks.getStoreUrl.mockReset();
		mocks.hashRoomId.mockReset();
		mocks.loadServerSnapshot.mockReset();
		mocks.saveServerSnapshot.mockReset();
		mocks.seedStore.mockReset();

		mocks.getEncryptionKey.mockResolvedValue({} as CryptoKey);
		mocks.hashRoomId.mockResolvedValue('hashed-regression-room');
		mocks.getStoreUrl.mockReturnValue(
			'http://localhost:1999/parties/tinybase/hashed-regression-room/store',
		);
		mocks.loadServerSnapshot.mockResolvedValue(false);
		mocks.saveServerSnapshot.mockResolvedValue(undefined);
		mocks.partySocketClose.mockReset();

		mocks.createEncryptedPartyKitSynchronizer.mockResolvedValue({
			destroy: vi.fn(async () => {}),
			startSync: vi.fn(async () => {}),
		});

		mocks.createIndexedDbPersister.mockImplementation((store: Store) => ({
			destroy: vi.fn(async () => {}),
			load: vi.fn(async () => {
				store.setContent([{}, {}]);
				store.setRow(TABLE_IDS.EVENTS, 'local-event', {
					deviceId: 'local-device',
					startDate: '2026-03-03T00:00:00.000Z',
					title: 'Local event',
					type: 'point',
				});
				store.setValue(
					STORE_VALUE_PROFILE,
					JSON.stringify({
						color: '#22c55e',
						name: 'Ada',
					}),
				);
			}),
			startAutoSave: vi.fn(async () => {}),
			stopAutoSave: vi.fn(async () => {}),
		}));
	});

	it('keeps local data when creating/joining a room with merge strategy', async () => {
		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(screen.getByTestId('event-count')).toHaveTextContent('1');
			expect(screen.getByTestId('has-profile')).toHaveTextContent('yes');
		});

		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: 'Create room' }),
			).toBeInTheDocument();
		});

		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		await waitFor(() => {
			expect(mocks.hashRoomId).toHaveBeenCalledWith('regression-room');
			expect(mocks.getEncryptionKey).toHaveBeenCalledWith('regression-room');
			expect(mocks.createEncryptedPartyKitSynchronizer).toHaveBeenCalledTimes(
				1,
			);
			expect(screen.getByTestId('event-count')).toHaveTextContent('1');
			expect(screen.getByTestId('has-profile')).toHaveTextContent('yes');
		});

		expect(mocks.loadServerSnapshot).toHaveBeenCalled();
	});

	it('renders after snapshot bootstrap even when no peer answers sync', async () => {
		mocks.createEncryptedPartyKitSynchronizer.mockResolvedValueOnce({
			destroy: vi.fn(async () => {}),
			startSync: vi.fn(() => new Promise(() => {})),
		});

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Create room' })).toBeVisible();
		});
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Create room' })).toBeVisible();
			expect(mocks.saveServerSnapshot).toHaveBeenCalled();
		});
	});

	it('covers additional edge cases in TinybaseProvider', async () => {
		vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
		vi.stubGlobal('__E2E_TESTS__', true);

		try {
			mocks.loadServerSnapshot.mockResolvedValue(true);
			mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
				destroy: vi.fn(async () => {}),
				load: vi.fn(async () => {
					store.setContent([{}, {}]);
				}),
				save: vi.fn(async () => {}),
				startAutoSave: vi.fn(async () => {}),
				stopAutoSave: vi.fn(async () => {}),
			}));

			render(
				<DataSynchronizationProvider>
					<TinybaseProvider>
						<RoomSyncProbe />
					</TinybaseProvider>
				</DataSynchronizationProvider>,
			);

			await waitFor(() => {
				expect(
					screen.queryByRole('button', { name: 'Create room' }),
				).toBeInTheDocument();
			});

			expect(mocks.seedStore).toHaveBeenCalled();
			expect(
				(window as unknown as { tinybaseStore: Store }).tinybaseStore,
			).toBeDefined();

			fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

			await waitFor(() => {
				expect(mocks.loadServerSnapshot).toHaveBeenCalled();
				expect(mocks.saveServerSnapshot).toHaveBeenCalled();
			});
		} finally {
			vi.unstubAllEnvs();
			vi.unstubAllGlobals();
		}
	});

	it.each([
		['in production', 'production', () => {}],
		[
			'on a device in a room',
			'preview',
			() => setItem(STORAGE_KEYS.ROOM, 'some-room'),
		],
		[
			'when opening an invite link',
			'preview',
			() => window.history.replaceState(null, '', '/?room=some-room'),
		],
	])('does not seed demo data %s', async (_case, vercelEnv, arrange) => {
		vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', vercelEnv);
		mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
			destroy: vi.fn(async () => {}),
			load: vi.fn(async () => {
				store.setContent([{}, {}]);
			}),
			save: vi.fn(async () => {}),
			startAutoSave: vi.fn(async () => {}),
			stopAutoSave: vi.fn(async () => {}),
		}));
		arrange();

		try {
			render(
				<DataSynchronizationProvider>
					<TinybaseProvider>
						<RoomSyncProbe />
					</TinybaseProvider>
				</DataSynchronizationProvider>,
			);
			await screen.findByRole('button', { name: 'Create room' });

			expect(mocks.seedStore).not.toHaveBeenCalled();
		} finally {
			vi.unstubAllEnvs();
			window.history.replaceState(null, '', '/');
		}
	});

	it.each([
		['tiny', 10],
		['medium', 1000],
		['large', 10_000],
		['huge', 60_000],
	])(
		'keeps %s datasets after joining a room',
		async (_sizeLabel, eventCount) => {
			mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
				destroy: vi.fn(async () => {}),
				load: vi.fn(async () => {
					store.setContent([{}, {}]);
					for (let index = 0; index < eventCount; index++) {
						store.setRow(TABLE_IDS.EVENTS, `local-event-${index}`, {
							deviceId: 'local-device',
							startDate: '2026-03-03T00:00:00.000Z',
							title: `e${index}`,
							type: 'point',
						});
					}

					store.setValue(
						STORE_VALUE_PROFILE,
						JSON.stringify({
							color: '#22c55e',
							name: 'Ada Large',
						}),
					);
				}),
				startAutoSave: vi.fn(async () => {}),
				stopAutoSave: vi.fn(async () => {}),
			}));

			render(
				<DataSynchronizationProvider>
					<TinybaseProvider>
						<RoomSyncProbe />
					</TinybaseProvider>
				</DataSynchronizationProvider>,
			);

			await waitFor(
				() => {
					expect(screen.getByTestId('event-count')).toHaveTextContent(
						String(eventCount),
					);
					expect(screen.getByTestId('has-profile')).toHaveTextContent('yes');
				},
				{ timeout: 30_000 },
			);

			fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

			await waitFor(
				() => {
					expect(
						mocks.createEncryptedPartyKitSynchronizer,
					).toHaveBeenCalledTimes(1);
					expect(screen.getByTestId('event-count')).toHaveTextContent(
						String(eventCount),
					);
					expect(screen.getByTestId('has-profile')).toHaveTextContent('yes');
				},
				{ timeout: 30_000 },
			);
		},
		120_000,
	);

	it(
		'closes the connection if unmounted before synchronizer is created',
		{ timeout: 20_000 },
		async () => {
			let resolveSynchronizer: (value: unknown) => void;
			mocks.createEncryptedPartyKitSynchronizer.mockReturnValue(
				new Promise((resolve) => {
					resolveSynchronizer = resolve;
				}),
			);

			mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
				destroy: vi.fn(async () => {}),
				load: vi.fn(async () => {
					store.setContent([{}, {}]);
					store.setRow(TABLE_IDS.EVENTS, 'local-event', {
						deviceId: 'local-device',
						startDate: '2026-03-03T00:00:00.000Z',
						title: 'Local event',
						type: 'point',
					});
				}),
				startAutoSave: vi.fn(async () => {}),
				stopAutoSave: vi.fn(async () => {}),
			}));

			const { unmount } = render(
				<DataSynchronizationProvider>
					<TinybaseProvider>
						<RoomSyncProbe />
					</TinybaseProvider>
				</DataSynchronizationProvider>,
			);

			// Wait for initial hydration and local load to complete
			await waitFor(() => {
				expect(
					screen.getByRole('button', { name: 'Create room' }),
				).toBeInTheDocument();
			});

			fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

			// Wait for connection to be created (hashRoomId is called first)
			await waitFor(() => {
				expect(mocks.hashRoomId).toHaveBeenCalled();
			});

			await waitFor(() => {
				expect(mocks.createEncryptedPartyKitSynchronizer).toHaveBeenCalled();
			});

			// Unmount while the synchronizer is still being created
			unmount();

			expect(mocks.partySocketClose).toHaveBeenCalled();

			// A synchronizer that resolves after unmounting is destroyed
			const destroy = vi.fn(async () => {});
			resolveSynchronizer!({ destroy, startSync: vi.fn(async () => {}) });
			await waitFor(() => {
				expect(destroy).toHaveBeenCalled();
			});
		},
	);

	it('keeps rendering local data when the room snapshot cannot be loaded', async () => {
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
		mocks.loadServerSnapshot.mockRejectedValue(
			new Error('Snapshot unavailable'),
		);

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Create room' })).toBeVisible();
		});
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		await waitFor(() => {
			expect(mocks.loadServerSnapshot).toHaveBeenCalledOnce();
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('[SYNC] Snapshot sync failed'),
				expect.any(Error),
			);
		});
		expect(screen.getByTestId('event-count')).toHaveTextContent('1');
		// Peers can still sync in real time while the snapshot is unavailable.
		expect(mocks.createEncryptedPartyKitSynchronizer).toHaveBeenCalled();
		// Saving without the server state could drop entries from the snapshot.
		expect(mocks.saveServerSnapshot).not.toHaveBeenCalled();
		warnSpy.mockRestore();
	});

	it('keeps rendering local data when room sync fails to connect', async () => {
		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
		mocks.hashRoomId.mockRejectedValueOnce(new Error('Sync failed'));

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: 'Create room' }),
			).toBeInTheDocument();
		});

		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		await waitFor(() => {
			expect(errorSpy).toHaveBeenCalledWith(
				'[SYNC] Failed to connect room sync:',
				expect.any(Error),
			);
		});
		expect(screen.getByTestId('event-count')).toHaveTextContent('1');
		expect(mocks.saveServerSnapshot).not.toHaveBeenCalled();
		errorSpy.mockRestore();
	});

	it('covers additional synchronization and error paths', async () => {
		vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
		vi.stubGlobal('__E2E_TESTS__', true);

		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
		const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

		mocks.seedStore.mockImplementation(() => {
			throw new Error('Seeding failed');
		});
		mocks.saveServerSnapshot.mockRejectedValue(new Error('Save failed'));

		// To trigger isStoreDataEmpty(store) as true
		mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
			destroy: vi.fn(async () => {}),
			load: vi.fn(async () => {
				store.setContent([{}, {}]);
			}),
			save: vi.fn(async () => {}),
			startAutoSave: vi.fn(async () => {}),
			stopAutoSave: vi.fn(async () => {}),
		}));

		let errorHandler: ((error: unknown) => void) | undefined;
		mocks.createEncryptedPartyKitSynchronizer.mockImplementation(
			async (_store, _connection, _key, onSynchronizerError) => {
				errorHandler = onSynchronizerError;
				return {
					destroy: vi.fn(async () => {}),
					startSync: vi.fn(async () => {}),
				};
			},
		);

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		// Wait for initial load and seeding failure
		await waitFor(() => {
			expect(errorSpy).toHaveBeenCalledWith(
				'Failed to seed demo data:',
				expect.any(Error),
			);
		});

		// Switch to fake timers before triggering sync
		vi.useFakeTimers();

		// Trigger room join
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		// Advance timers to let connectRoomSync proceed
		for (let i = 0; i < 20; i++) {
			await vi.advanceTimersByTimeAsync(10);
		}

		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('[SYNC] Snapshot sync failed'),
			expect.any(Error),
		);

		// Trigger synchronizer errors
		expect(errorHandler).toBeDefined();
		errorHandler!(new Error('No response from peer')); // Expected timeout
		expect(infoSpy).toHaveBeenCalledWith(
			'Synchronizer waiting for peers:',
			expect.any(Error),
		);

		errorHandler!(new Error('Generic sync error'));
		expect(errorSpy).toHaveBeenCalledWith(
			'Synchronizer error:',
			expect.any(Error),
		);

		vi.unstubAllEnvs();
		errorSpy.mockRestore();
		infoSpy.mockRestore();
		warnSpy.mockRestore();
	});

	it('handles WebSocket reconnection and re-bootstrapping from server snapshot', async () => {
		let openListener: (() => void) | undefined;
		mocks.partySocketAddEventListener.mockImplementation((type, listener) => {
			if (type === 'open') {
				openListener = listener;
			}
		});

		mocks.loadServerSnapshot.mockResolvedValue(true);

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		// Wait for initial hydration and local load to complete
		await waitFor(() => {
			expect(
				screen.getByRole('button', { name: 'Create room' }),
			).toBeInTheDocument();
		});

		// Trigger room join
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		// Wait for initial bootstrap to complete and synchronizer to be created
		await waitFor(() => {
			expect(mocks.createEncryptedPartyKitSynchronizer).toHaveBeenCalled();
			expect(openListener).toBeDefined();
		});

		// The first open is the initial connection, not a reconnect
		openListener!();

		// Reset calls to focus on reconnection-triggered bootstrap
		mocks.loadServerSnapshot.mockClear();
		mocks.saveServerSnapshot.mockClear();

		// Trigger the captured WebSocket 'open' event listener
		openListener!();

		// Verify that a secondary bootstrap (isInitial = false) has occurred
		await waitFor(() => {
			// loadServerSnapshot should be called during re-bootstrapping
			expect(mocks.loadServerSnapshot).toHaveBeenCalledTimes(1);
			// Offline changes are pushed after merging the server snapshot
			expect(mocks.saveServerSnapshot).toHaveBeenCalled();
		});
	});

	it('covers edge cases of getErrorMessage, expected timeout checking, and the initialize catch handler', async () => {
		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
		const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});

		let errorHandler: ((error: unknown) => void) | undefined;
		mocks.createEncryptedPartyKitSynchronizer.mockImplementation(
			async (_store, _connection, _key, onSynchronizerError) => {
				errorHandler = onSynchronizerError;
				return {
					destroy: vi.fn(async () => {}),
					startSync: vi.fn(async () => {}),
				};
			},
		);

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		// Wait for initialize catch block to set isLocalReady to true
		await waitFor(() => {
			expect(screen.getByTestId('event-count')).toBeInTheDocument();
		});

		// Trigger joinRoom and connectRoomSync
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

		// Wait for synchronizer creation to get the captured errorHandler
		await waitFor(() => {
			expect(mocks.createEncryptedPartyKitSynchronizer).toHaveBeenCalled();
			expect(errorHandler).toBeDefined();
		});

		// 2. Test getErrorMessage and isExpectedSynchronizerTimeout variations via the errorHandler
		// Case A: string direct error
		errorHandler!('Some string error');
		expect(errorSpy).toHaveBeenLastCalledWith(
			'Synchronizer error:',
			'Some string error',
		);

		// Case B: non-Error object
		errorHandler!({ custom: 'error details' });
		expect(errorSpy).toHaveBeenLastCalledWith('Synchronizer error:', {
			custom: 'error details',
		});

		// Case C: undefined/null String conversion
		errorHandler!(null);
		expect(errorSpy).toHaveBeenLastCalledWith('Synchronizer error:', null);

		// Case D: Synchronizer Timeout (expecting info log instead of error log)
		errorHandler!(new Error('No response from peer'));
		expect(infoSpy).toHaveBeenLastCalledWith(
			'Synchronizer waiting for peers:',
			expect.any(Error),
		);

		errorSpy.mockRestore();
		infoSpy.mockRestore();
	});

	it('saves changes after a debounce and backs off after failures', async () => {
		const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<RoomSyncProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Create room' })).toBeVisible();
		});
		fireEvent.click(screen.getByRole('button', { name: 'Create room' }));
		await waitFor(() => {
			expect(mocks.saveServerSnapshot).toHaveBeenCalledOnce();
		});

		const store = (window as unknown as { tinybaseStore: Store }).tinybaseStore;
		mocks.saveServerSnapshot.mockClear();
		mocks.saveServerSnapshot.mockRejectedValue(new Error('Save failed'));

		vi.useFakeTimers();
		store.setRow(TABLE_IDS.EVENTS, 'debounced-event', {
			deviceId: 'local-device',
			startDate: '2026-03-03T00:00:00.000Z',
			title: 'Debounced event',
			type: 'point',
		});
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.saveServerSnapshot).toHaveBeenCalledOnce();

		// Changes during the backoff do not trigger extra requests
		store.setCell(TABLE_IDS.EVENTS, 'debounced-event', 'title', 'Edited');
		await vi.advanceTimersByTimeAsync(1100);
		expect(mocks.saveServerSnapshot).toHaveBeenCalledOnce();

		mocks.saveServerSnapshot.mockResolvedValue(undefined);
		await vi.advanceTimersByTimeAsync(5000);
		expect(mocks.saveServerSnapshot).toHaveBeenCalledTimes(2);

		// Without changes, nothing is saved periodically
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		expect(mocks.saveServerSnapshot).toHaveBeenCalledTimes(2);

		warnSpy.mockRestore();
		vi.useRealTimers();
	});

	it('applies the clear join strategy, syncs the profile id to localStorage, and logs startSync errors', async () => {
		const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

		mocks.createIndexedDbPersister.mockImplementationOnce((store: Store) => ({
			destroy: vi.fn(async () => {}),
			load: vi.fn(async () => {
				store.setContent([{}, {}]);
				store.setValue(STORE_VALUE_SELECTED_PROFILE_ID, 'profile-123');
			}),
			startAutoSave: vi.fn(async () => {}),
			stopAutoSave: vi.fn(async () => {}),
		}));

		mocks.createEncryptedPartyKitSynchronizer.mockResolvedValueOnce({
			destroy: vi.fn(async () => {}),
			startSync: vi.fn().mockRejectedValueOnce(new Error('startSync failed')),
		});

		function CustomRoomProbe() {
			const { joinRoom } = useContext(DataSynchronizationContext);
			return (
				<button onClick={() => joinRoom('clear-room', 'clear')} type="button">
					Join Clear Room
				</button>
			);
		}

		render(
			<DataSynchronizationProvider>
				<TinybaseProvider>
					<CustomRoomProbe />
				</TinybaseProvider>
			</DataSynchronizationProvider>,
		);

		await waitFor(() => {
			expect(getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)).toBe('profile-123');
		});

		fireEvent.click(screen.getByRole('button', { name: 'Join Clear Room' }));

		await waitFor(() => {
			expect(errorSpy).toHaveBeenCalledWith(
				'Failed to start synchronizer:',
				expect.any(Error),
			);
		});

		errorSpy.mockRestore();
	});
});
