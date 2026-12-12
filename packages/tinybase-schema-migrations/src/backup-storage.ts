import type { BackupStorage, MigrationBackup } from './types';

const OBJECT_STORE_NAME = 'backups';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const DEFAULT_BACKUP_MAX_AGE_DAYS = 31;
export const DEFAULT_BACKUP_MAX_COUNT = 5;

function requestToPromise<Result>(request: IDBRequest<Result>) {
	return new Promise<Result>((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

function openDatabase(
	indexedDb: IDBFactory,
	name: string,
): Promise<IDBDatabase> {
	const request = indexedDb.open(name, 1);
	request.onupgradeneeded = () => {
		request.result.createObjectStore(OBJECT_STORE_NAME, { keyPath: 'id' });
	};
	return requestToPromise(request);
}

/**
 * Keeps backups in their own IndexedDB database on this device. They are
 * never synced, so the server never holds a second copy.
 */
export function createIndexedDbBackupStorage(
	name: string,
	indexedDb: IDBFactory = globalThis.indexedDB,
): BackupStorage {
	const run = async <Result>(
		mode: IDBTransactionMode,
		action: (store: IDBObjectStore) => IDBRequest<Result>,
	): Promise<Result> => {
		if (!indexedDb) {
			throw new Error('IndexedDB is not available for migration backups.');
		}
		const database = await openDatabase(indexedDb, name);
		try {
			const transaction = database.transaction(OBJECT_STORE_NAME, mode);
			const completion = new Promise<void>((resolve, reject) => {
				transaction.oncomplete = () => resolve();
				transaction.onerror = () => reject(transaction.error);
				transaction.onabort = () => reject(transaction.error);
			});
			const result = await requestToPromise(
				action(transaction.objectStore(OBJECT_STORE_NAME)),
			);
			await completion;
			return result;
		} finally {
			database.close();
		}
	};

	return {
		delete: async (id) => {
			await run('readwrite', (store) => store.delete(id));
		},
		list: () =>
			run(
				'readonly',
				(store) => store.getAll() as IDBRequest<MigrationBackup[]>,
			),
		save: async (backup) => {
			await run('readwrite', (store) => store.put(backup));
		},
	};
}

export function createMemoryBackupStorage(): BackupStorage & {
	backups: Map<string, MigrationBackup>;
} {
	const backups = new Map<string, MigrationBackup>();
	return {
		backups,
		delete: async (id) => {
			backups.delete(id);
		},
		list: async () =>
			[...backups.values()].map((backup) => structuredClone(backup)),
		save: async (backup) => {
			backups.set(backup.id, structuredClone(backup));
		},
	};
}

/**
 * Backups are temporary: drops the ones older than `maxAgeDays`. Of the rest,
 * keeps the `maxCount` newest plus, for every migration version, the oldest
 * backup taken before it ran, which holds the data from before that version.
 * Returns the ids of deleted backups.
 */
export async function pruneBackups(
	storage: BackupStorage,
	{
		maxAgeDays = DEFAULT_BACKUP_MAX_AGE_DAYS,
		maxCount = DEFAULT_BACKUP_MAX_COUNT,
		now = Date.now(),
	}: { maxAgeDays?: number; maxCount?: number; now?: number } = {},
): Promise<string[]> {
	const backups = await storage.list();
	backups.sort((a, b) => b.createdAt - a.createdAt);

	const firstBackupByVersion = new Map<number, string>();
	for (const backup of backups) {
		for (const version of backup.versions) {
			firstBackupByVersion.set(version, backup.id);
		}
	}
	const pinned = new Set(firstBackupByVersion.values());

	const expired = backups.filter(
		(backup, index) =>
			now - backup.createdAt > maxAgeDays * MS_PER_DAY ||
			(index >= maxCount && !pinned.has(backup.id)),
	);
	for (const backup of expired) {
		await storage.delete(backup.id);
	}
	return expired.map(({ id }) => id);
}
