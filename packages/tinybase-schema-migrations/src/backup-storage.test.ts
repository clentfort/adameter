import type { MigrationBackup } from './types';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import {
	createIndexedDbBackupStorage,
	createMemoryBackupStorage,
	pruneBackups,
} from './backup-storage';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-09T12:00:00Z');

function buildBackup(
	id: string,
	ageInDays: number,
	versions: number[] = [1],
): MigrationBackup {
	return {
		changes: {
			cells: [
				{
					after: 'dog',
					before: undefined,
					cellId: 'species',
					rowId: 'fido',
					tableId: 'pets',
				},
			],
			values: [{ after: undefined, before: 'Ada', valueId: 'owner' }],
		},
		content: [{ pets: { fido: { kind: 'dog' } } }, { owner: 'Ada' }],
		createdAt: NOW - ageInDays * DAY,
		fromVersion: 0,
		id,
		reason: 'load',
		toVersion: 2,
		versions,
	};
}

describe('createIndexedDbBackupStorage', () => {
	it('saves, lists and deletes backups', async () => {
		const storage = createIndexedDbBackupStorage('test', new IDBFactory());
		const backup = buildBackup('b1', 0);

		await storage.save(backup);
		expect(await storage.list()).toEqual([backup]);

		await storage.save({ ...backup, revertedAt: NOW });
		expect(await storage.list()).toEqual([{ ...backup, revertedAt: NOW }]);

		await storage.delete('b1');
		expect(await storage.list()).toEqual([]);
	});

	it('fails loudly without IndexedDB', async () => {
		const storage = createIndexedDbBackupStorage(
			'test',
			undefined as unknown as IDBFactory,
		);
		await expect(storage.list()).rejects.toThrow('IndexedDB');
	});
});

describe('pruneBackups', () => {
	it('deletes backups older than a month', async () => {
		const storage = createMemoryBackupStorage();
		await storage.save(buildBackup('fresh', 1));
		await storage.save(buildBackup('old', 40));

		expect(await pruneBackups(storage, { now: NOW })).toEqual(['old']);
		expect([...storage.backups.keys()]).toEqual(['fresh']);
	});

	it('keeps the newest ones and the first backup of every version', async () => {
		const storage = createMemoryBackupStorage();
		await storage.save(buildBackup('first-v1', 10, [1]));
		await storage.save(buildBackup('later-v1', 5, [1]));
		await storage.save(buildBackup('newest', 1, [2]));

		const deleted = await pruneBackups(storage, { maxCount: 1, now: NOW });

		expect(deleted).toEqual(['later-v1']);
		expect([...storage.backups.keys()].sort()).toEqual(['first-v1', 'newest']);
	});
});
