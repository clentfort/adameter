import type { Content, MergeableStore } from 'tinybase';
import type { MigrationRegistry } from 'tinybase-schema-migrations';
import { render, screen, waitFor } from '@testing-library/react';
import { useContext, useEffect } from 'react';
import { createMergeableStore } from 'tinybase';
import {
	createMemoryBackupStorage,
	getDataVersion,
	setDataVersion,
	VERSION_TABLE_ID,
} from 'tinybase-schema-migrations';
import { useStore } from 'tinybase/ui-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATION_REGISTRY } from '@/lib/migrations/registry';
import { clear } from '@/lib/storage';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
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
	registry: undefined as MigrationRegistry | undefined,
	saveServerSnapshot: vi.fn(),
}));

vi.mock('@/lib/migrations/registry', async (importOriginal) => {
	const original =
		await importOriginal<typeof import('@/lib/migrations/registry')>();
	return {
		get MIGRATION_REGISTRY() {
			return mocks.registry ?? original.MIGRATION_REGISTRY;
		},
	};
});

vi.mock('partysocket', () => ({
	default: class MockPartySocket {
		partySocketOptions = { host: 'localhost:1999', room: 'test-room' };
		name = 'tinybase';
		readyState = 1;
		addEventListener() {}
		close() {}
		removeEventListener() {}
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

/** Local data in every old shape the app migrates. */
const LEGACY_CONTENT: Content = [
	{
		[TABLE_IDS.DIAPER_CHANGES]: {
			c1: {
				containsStool: false,
				containsUrine: true,
				diaperProductId: 'p1',
				timestamp: '2026-03-01T10:00:00.000Z',
			},
		},
		[TABLE_IDS.DIAPER_PRODUCTS]: {
			p1: { costPerDiaper: 0.25, isReusable: false, name: 'Brand' },
		},
		[TABLE_IDS.FEEDING_SESSIONS]: {
			f1: {
				breast: 'left',
				durationInSeconds: 600,
				startTime: '2026-03-01T09:00:00.000Z',
			},
		},
		[TABLE_IDS.PROFILES]: { kid: { name: 'Kid' } },
		[TABLE_IDS.TEETHING]: {
			'71': { date: '2026-03-01', profileId: 'kid', toothId: 71 },
		},
	},
	{
		feedingInProgress: JSON.stringify({
			breast: 'right',
			startTime: '2026-03-01T12:00:00.000Z',
		}),
		showFeeding: false,
	},
];

function expectNewShape(store: MergeableStore) {
	expect(store.getValues()).toEqual({});
	expect(store.getRow(TABLE_IDS.DIAPER_PRODUCTS, 'p1')).toEqual({
		isReusable: false,
		name: 'Brand',
	});
	expect(store.getRow(TABLE_IDS.DIAPER_PURCHASES, 'estimated-p1')).toEqual({
		diaperCount: 1,
		diaperProductId: 'p1',
		isEstimated: true,
		purchaseDate: '2026-03-01',
		totalPrice: 0.25,
	});
	expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'f1')).toEqual({
		breast: 'left',
		endTime: '2026-03-01T09:10:00.000Z',
		startTime: '2026-03-01T09:00:00.000Z',
		type: 'breast',
	});
	expect(store.getRow(TABLE_IDS.PROFILES, 'kid')).toEqual({
		name: 'Kid',
		trackDiapers: true,
		trackFeeding: false,
	});
	expect(store.getRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:kid')).toEqual({
		breast: 'right',
		profileId: 'kid',
		sessionId: 'feeding-2026-03-01T12:00:00.000Z',
		startTime: '2026-03-01T12:00:00.000Z',
		type: 'breast',
	});
	expect(store.getTable(TABLE_IDS.TEETHING)).toEqual({
		'tooth:kid:71': { date: '2026-03-01', profileId: 'kid', toothId: 71 },
	});
	expect(getDataVersion(store)).toBe(5);
	// Keeps app versions from before this system from re-running their
	// migrations on the data.
	expect(store.getRowIds('_migrations')).toHaveLength(13);
}

let storeOfApp: MergeableStore | undefined;
let savedOnAutoSave: Content | undefined;

function Probe() {
	const store = useStore() as MergeableStore;
	useEffect(() => {
		storeOfApp = store;
	}, [store]);
	const { joinRoom } = useContext(DataSynchronizationContext);
	return (
		<button onClick={() => joinRoom('old-room', 'merge')} type="button">
			Join room
		</button>
	);
}

function mockLocalData(content: Content) {
	mocks.createIndexedDbPersister.mockImplementation(
		(store: MergeableStore) => ({
			destroy: vi.fn(async () => {}),
			load: vi.fn(async () => {
				store.setContent(content);
			}),
			startAutoSave: vi.fn(async () => {
				savedOnAutoSave = store.getContent();
			}),
			stopAutoSave: vi.fn(async () => {}),
		}),
	);
}

function renderApp(backupStorage = createMemoryBackupStorage()) {
	render(
		<DataSynchronizationProvider>
			<TinybaseProvider backupStorage={backupStorage}>
				<Probe />
			</TinybaseProvider>
		</DataSynchronizationProvider>,
	);
	return backupStorage;
}

describe('TinybaseProvider migrations', () => {
	beforeEach(() => {
		clear();
		storeOfApp = undefined;
		savedOnAutoSave = undefined;
		mocks.registry = undefined;
		for (const mock of Object.values(mocks)) {
			if (typeof mock === 'function') mock.mockReset();
		}
		mocks.getEncryptionKey.mockResolvedValue({} as CryptoKey);
		mocks.hashRoomId.mockResolvedValue('hashed-old-room');
		mocks.getStoreUrl.mockReturnValue('http://localhost:1999/store');
		mocks.loadServerSnapshot.mockResolvedValue(false);
		mocks.saveServerSnapshot.mockResolvedValue(undefined);
		mocks.createEncryptedPartyKitSynchronizer.mockResolvedValue({
			destroy: vi.fn(async () => {}),
			startSync: vi.fn(async () => {}),
		});
	});

	afterEach(() => {
		storeOfApp?.setContent([{}, {}]);
	});

	it('migrates old local data, after keeping a copy, before the app runs', async () => {
		mockLocalData(LEGACY_CONTENT);

		const backups = renderApp();

		await screen.findByRole('button', { name: 'Join room' });
		expectNewShape(storeOfApp!);
		// Only migrated data is ever saved.
		expect(savedOnAutoSave).toEqual(storeOfApp!.getContent());

		const [backup] = backups.backups.values();
		expect(backup.content).toEqual(LEGACY_CONTENT);
		expect(backup.versions).toEqual([1, 2, 3, 4, 5]);
	});

	it('migrates the old snapshot of a room joined with an empty device', async () => {
		mockLocalData([{}, {}]);
		const room = createMergeableStore('old-device');
		room.setContent(LEGACY_CONTENT);
		let savedSnapshot: Content | undefined;
		mocks.loadServerSnapshot.mockImplementation(
			async (store: MergeableStore) => {
				store.applyMergeableChanges(room.getMergeableContent());
				return true;
			},
		);
		mocks.saveServerSnapshot.mockImplementation(
			async (store: MergeableStore) => {
				savedSnapshot ??= store.getContent();
			},
		);

		const backups = renderApp();
		(await screen.findByRole('button', { name: 'Join room' })).click();

		await waitFor(() => expect(savedSnapshot).toBeDefined());
		expectNewShape(storeOfApp!);
		// The first snapshot saved back to the room is already migrated.
		expect(savedSnapshot).toEqual(storeOfApp!.getContent());
		// The copy stays on the device and holds the merged old data.
		const [backup] = backups.backups.values();
		expect(backup.reason).toBe('server-snapshot');
		expect(backup.content[0][TABLE_IDS.FEEDING_SESSIONS]).toEqual(
			LEGACY_CONTENT[0][TABLE_IDS.FEEDING_SESSIONS],
		);
	});

	it('tells the user and keeps the data when a migration fails', async () => {
		mocks.registry = {
			migrations: [
				...MIGRATION_REGISTRY.migrations.slice(0, 2),
				{
					...MIGRATION_REGISTRY.migrations[2],
					migrate: (store) => {
						store.setCell(TABLE_IDS.FEEDING_SESSIONS, 'f1', 'type', 'breast');
						throw new Error('broken migration');
					},
				},
			],
		};
		mockLocalData(LEGACY_CONTENT);

		renderApp();

		expect(
			await screen.findByText('Your data could not be updated'),
		).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
		expect(screen.getByRole('button', { name: 'Download data' })).toBeVisible();
		expect(screen.queryByRole('button', { name: 'Join room' })).toBeNull();
		// Nothing was autosaved and the data is unchanged.
		expect(savedOnAutoSave).toBeUndefined();
		const store = mocks.createIndexedDbPersister.mock
			.calls[0][0] as MergeableStore;
		expect(store.getContent()).toEqual(LEGACY_CONTENT);
	});

	it('asks for an update when the data comes from a newer app version', async () => {
		const newer = createMergeableStore();
		newer.setRow(TABLE_IDS.PROFILES, 'kid', { name: 'Kid', trackFeeding: 1 });
		setDataVersion(newer, 99);
		const newerContent = newer.getContent();
		mockLocalData(newerContent);

		renderApp();

		expect(await screen.findByText('Update required')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Join room' })).toBeNull();
		const store = mocks.createIndexedDbPersister.mock
			.calls[0][0] as MergeableStore;
		expect(store.getContent()).toEqual(newerContent);
		expect(store.getTable(VERSION_TABLE_ID)).toEqual({
			'99': { version: 99 },
		});
	});
});
