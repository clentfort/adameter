'use client';

import type { MergeableStore } from 'tinybase';
import type { BackupStorage, Migrator } from 'tinybase-schema-migrations';
import type { Persister } from 'tinybase/persisters';
import type { RoomSyncStatus } from '@/lib/tinybase-sync/room-sync';
import {
	useContext,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react';
import { createMergeableStore } from 'tinybase';
import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db';
import { Provider } from 'tinybase/ui-react';
import {
	MigrationFailedScreen,
	RoomLoadFailedScreen,
	UpdateRequiredScreen,
} from '@/components/migration-status-screen';
import { SplashScreen } from '@/components/splash-screen';
import { logger } from '@/lib/logger';
import {
	createAppMigrator,
	pruneMigrationBackups,
} from '@/lib/migrations/app-migrator';
import { addLegacyMigrationMarkers } from '@/lib/migrations/legacy-migration-markers';
import { getItem, setItem, STORAGE_KEYS } from '@/lib/storage';
import {
	STORE_VALUE_SELECTED_PROFILE_ID,
	TINYBASE_LOCAL_DB_NAME,
} from '@/lib/tinybase-sync/constants';
import { startRoomSync } from '@/lib/tinybase-sync/room-sync';
import { isStoreDataEmpty } from '@/lib/tinybase-sync/store-utils';
import { ROOM_INVITE_PARAM } from '@/utils/room-invite';
import { DataSynchronizationContext } from './data-synchronization-context';
import { RoomSyncStatusContext } from './room-sync-status-context';

const defaultStore = createMergeableStore();

interface TinybaseProviderProps {
	/** Where pre-migration copies are kept. Defaults to IndexedDB. */
	backupStorage?: BackupStorage;
	children: React.ReactNode;
}

class MigrationBlockedError extends Error {
	constructor(state: string) {
		super(`Data migration did not complete (${state}).`);
		this.name = 'MigrationBlockedError';
	}
}

async function migrateOrThrow(
	store: MergeableStore,
	migrator: Migrator,
	reason: string,
) {
	const status = await migrator.run(reason);
	if (status.state !== 'ready') {
		throw new MigrationBlockedError(status.state);
	}
	addLegacyMigrationMarkers(store);
}

// A device that is in a room, or is about to join one, gets that room's data.
function usesRoom(): boolean {
	return (
		getItem(STORAGE_KEYS.ROOM) !== null ||
		new URLSearchParams(window.location.search).has(ROOM_INVITE_PARAM)
	);
}

// Previews are public, so they get invented data instead of a copy of a real
// room. `NEXT_PUBLIC_SEED_DATA=true` does the same for local development.
async function seedDemoDataIfEmpty(
	store: MergeableStore,
	persister: Persister,
): Promise<void> {
	// Tested inline, so the bundler removes the import below from production.
	if (
		process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview' &&
		process.env.NEXT_PUBLIC_SEED_DATA !== 'true'
	) {
		return;
	}
	if (!isStoreDataEmpty(store) || usesRoom()) {
		return;
	}

	try {
		const { seedStore } = await import('@/lib/seed-data');
		seedStore(store);
		await persister.save();
	} catch (error) {
		logger.error('Failed to seed demo data:', error);
	}
}

export function TinybaseProvider({
	backupStorage,
	children,
}: TinybaseProviderProps) {
	const { isHydrated, joinStrategy, resetJoinStrategy, room } = useContext(
		DataSynchronizationContext,
	);
	const joinStrategyRef = useRef(joinStrategy);
	joinStrategyRef.current = joinStrategy;
	const storeRef = useRef<MergeableStore>(defaultStore);
	const migrationRef = useRef<ReturnType<typeof createAppMigrator>>(null);
	migrationRef.current ??= createAppMigrator(storeRef.current, backupStorage);
	const { migrator } = migrationRef.current;
	const migrationStatus = useSyncExternalStore(
		migrator.subscribe,
		migrator.getStatus,
		migrator.getStatus,
	);
	const [isLocalReady, setIsLocalReady] = useState(false);
	const [syncStatus, setSyncStatus] = useState<RoomSyncStatus>();

	useEffect(() => {
		let isDisposed = false;
		let stopWatchingMigrations: (() => void) | undefined;

		const store = storeRef.current;
		const localPersister = createIndexedDbPersister(
			store,
			TINYBASE_LOCAL_DB_NAME,
		);

		const initialize = async () => {
			const startLoad = performance.now();
			await localPersister.load();
			logger.log(
				`[PERF] Local IndexedDB load took ${(performance.now() - startLoad).toFixed(2)}ms`,
			);

			await seedDemoDataIfEmpty(store, localPersister);

			// Data may be in the shape of any older app version. Never run the
			// app or save anything before it is migrated.
			await migrator.revertRevokedMigrations().catch((error: unknown) => {
				// Without a revert the data stays as the revoked migration left it,
				// which is no worse than before. Migrating must still go ahead.
				logger.error(
					'[MIGRATIONS] Failed to revert revoked migrations:',
					error,
				);
			});
			await migrateOrThrow(store, migrator, 'local-load');
			if (isDisposed) return;
			stopWatchingMigrations = migrator.watch();
			pruneMigrationBackups(migrationRef.current!.backups);

			await localPersister.startAutoSave();

			const localSelectedProfileId = store.getValue(
				STORE_VALUE_SELECTED_PROFILE_ID,
			);
			if (
				typeof localSelectedProfileId === 'string' &&
				!getItem(STORAGE_KEYS.SELECTED_PROFILE_ID)
			) {
				setItem(STORAGE_KEYS.SELECTED_PROFILE_ID, localSelectedProfileId);
			}

			if (!isDisposed) {
				setIsLocalReady(true);
			}
		};

		void initialize().catch((error: unknown) => {
			if (error instanceof MigrationBlockedError) {
				// The migration status screen explains what happened.
				logger.error('[MIGRATIONS] Local data was not migrated:', error);
				return;
			}
			if (!isDisposed) {
				setIsLocalReady(true);
			}
		});

		return () => {
			isDisposed = true;
			stopWatchingMigrations?.();
			void localPersister.stopAutoSave();
			void localPersister.destroy();
		};
	}, [migrator]);

	useEffect(() => {
		if (!isHydrated || !isLocalReady) {
			return;
		}

		if (!room) {
			setSyncStatus(undefined);
			return;
		}

		return startRoomSync({
			joinStrategy: joinStrategyRef.current,
			onJoinStrategyApplied: resetJoinStrategy,
			onStatusChange: setSyncStatus,
			prepareMergedSnapshot: () =>
				migrateOrThrow(storeRef.current, migrator, 'server-snapshot'),
			room,
			store: storeRef.current,
		});
	}, [isHydrated, isLocalReady, migrator, resetJoinStrategy, room]);

	useEffect(() => {
		if (typeof window !== 'undefined') {
			const isDevelopment = process.env.NODE_ENV === 'development';
			const isPreview = process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview';
			const isTest = (window as unknown as { __E2E_TESTS__?: boolean })
				.__E2E_TESTS__;

			if (isDevelopment || isPreview || isTest) {
				Object.assign(window, {
					tinybaseLocalReady: isLocalReady,
					tinybaseStore: storeRef.current,
				});
			}
		}
	}, [isLocalReady]);

	if (migrationStatus.state === 'failed') {
		return <MigrationFailedScreen store={storeRef.current} />;
	}

	if (migrationStatus.state === 'newer-data') {
		return <UpdateRequiredScreen />;
	}

	// A destructive join must finish before the user can edit the new room.
	if (room && joinStrategy === 'clear') {
		return syncStatus === 'offline' ? (
			<RoomLoadFailedScreen />
		) : (
			<SplashScreen />
		);
	}

	if (!isHydrated || !isLocalReady) {
		return <SplashScreen />;
	}

	return (
		<Provider store={storeRef.current}>
			<RoomSyncStatusContext.Provider value={syncStatus}>
				{children}
			</RoomSyncStatusContext.Provider>
		</Provider>
	);
}
