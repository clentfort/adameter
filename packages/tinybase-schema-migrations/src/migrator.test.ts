import type { Migration, MigrationRegistry } from './types';
import { createMergeableStore } from 'tinybase';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryBackupStorage } from './backup-storage';
import { createMigrator } from './migrator';
import { getDataVersion, setDataVersion, VERSION_TABLE_ID } from './registry';
import { moveOwner, renameKind, testRegistry } from './test-migrations';

function createDevice(
	id: string,
	registry: MigrationRegistry = testRegistry,
	getNow: () => number = Date.now,
) {
	const store = createMergeableStore(id, getNow);
	const backups = createMemoryBackupStorage();
	const migrator = createMigrator({ backups, registry, store });
	return { backups, migrator, store };
}

function waitForWatch() {
	return new Promise((resolve) => setTimeout(resolve, 10));
}

describe('createMigrator', () => {
	it('backs up the data before migrating it', async () => {
		const { backups, migrator, store } = createDevice('a');
		store
			.setRow('pets', 'fido', { kind: 'dog' })
			.setValue('defaultOwner', 'Ada');
		const legacyContent = store.getContent();

		const status = await migrator.run('load');

		expect(status).toEqual({ dataVersion: 2, state: 'ready' });
		expect(store.getRow('pets', 'fido')).toEqual({ species: 'dog' });
		expect(store.getRow('owners', 'default')).toEqual({ name: 'Ada' });
		expect(store.hasValue('defaultOwner')).toBe(false);
		expect(getDataVersion(store)).toBe(2);

		const [backup] = backups.backups.values();
		expect(backup.content).toEqual(legacyContent);
		expect(backup.versions).toEqual([1, 2]);
		expect(backup.fromVersion).toBe(0);
		expect(backup.toVersion).toBe(2);
	});

	it('only stamps the version when nothing needs migrating', async () => {
		const { backups, migrator, store } = createDevice('a');
		store.setRow('pets', 'fido', { species: 'dog' });

		await migrator.run('load');
		await migrator.run('load');

		expect(store.getTables()).toEqual({
			pets: { fido: { species: 'dog' } },
			[VERSION_TABLE_ID]: { '2': { version: 2 } },
		});
		expect(backups.backups.size).toBe(0);
	});

	it('leaves data untouched and reports a failing migration', async () => {
		const broken: Migration = {
			...moveOwner,
			migrate: (store) => {
				store.setRow('owners', 'default', { name: 'half' });
				throw new Error('boom');
			},
		};
		const { backups, migrator, store } = createDevice('a', {
			migrations: [renameKind, broken],
		});
		store
			.setRow('pets', 'fido', { kind: 'dog' })
			.setValue('defaultOwner', 'Ada');
		const before = store.getMergeableContent();

		const status = await migrator.run('load');

		expect(status.state).toBe('failed');
		expect(String((status as { error: unknown }).error)).toContain('boom');
		expect(store.getMergeableContent()).toEqual(before);
		expect(backups.backups.size).toBe(0);
	});

	it('does not migrate when the backup cannot be saved', async () => {
		const { migrator, store } = createDevice('a');
		const failing = createDevice('b');
		const migratorWithoutBackups = createMigrator({
			backups: {
				...failing.backups,
				save: vi.fn().mockRejectedValue(new Error('quota exceeded')),
			},
			registry: testRegistry,
			store,
		});
		store.setRow('pets', 'fido', { kind: 'dog' });

		const status = await migratorWithoutBackups.run('load');

		expect(status.state).toBe('failed');
		expect(store.getRow('pets', 'fido')).toEqual({ kind: 'dog' });
		expect(migrator.getStatus().state).toBe('idle');
	});

	it('refuses data written by a newer app version', async () => {
		const { migrator, store } = createDevice('a');
		setDataVersion(store, 7);
		store.setRow('pets', 'fido', { kind: 'new meaning', species: 'dog' });

		const status = await migrator.run('load');

		expect(status).toEqual({
			appVersion: 2,
			dataVersion: 7,
			state: 'newer-data',
		});
		expect(store.getRow('pets', 'fido')).toEqual({
			kind: 'new meaning',
			species: 'dog',
		});
	});

	it('migrates old-shape data synced in later by an older app', async () => {
		const upgraded = createDevice('new');
		const outdated = createDevice('old');
		await upgraded.migrator.run('load');
		const stopWatching = upgraded.migrator.watch();

		outdated.store.setRow('pets', 'rex', { kind: 'cat' });
		upgraded.store.merge(outdated.store);
		await waitForWatch();
		upgraded.store.merge(outdated.store);

		for (const { store } of [upgraded, outdated]) {
			expect(store.getRow('pets', 'rex')).toEqual({ species: 'cat' });
			expect(getDataVersion(store)).toBe(2);
		}
		stopWatching();
	});

	it('does not run again for its own writes or unrelated tables', async () => {
		const { migrator, store } = createDevice('a');
		const run = vi.spyOn(migrator, 'run');
		await migrator.run('load');
		const stopWatching = migrator.watch();
		const listener = vi.fn();
		migrator.subscribe(listener);

		store.setRow('unrelated', 'r1', { a: 1 });
		await waitForWatch();

		expect(listener).not.toHaveBeenCalled();
		expect(run).toHaveBeenCalledTimes(1);
		stopWatching();
	});

	it('converges without duplicates when devices upgrade independently', async () => {
		const deviceA = createDevice('a');
		const deviceB = createDevice('b');
		deviceA.store
			.setRow('pets', 'fido', { kind: 'dog' })
			.setValue('defaultOwner', 'Ada');
		deviceB.store.merge(deviceA.store);

		await deviceA.migrator.run('load');
		await deviceB.migrator.run('load');
		deviceA.store.merge(deviceB.store);

		expect(deviceA.store.getContent()).toEqual(deviceB.store.getContent());
		expect(deviceA.store.getTable('owners')).toEqual({
			default: { name: 'Ada' },
		});
		expect(deviceA.store.getRow('pets', 'fido')).toEqual({ species: 'dog' });
	});

	it('keeps migrated data when the old data has a clock ahead of ours', async () => {
		const start = Date.parse('2026-12-09T10:00:00Z');
		let time = start;
		// The old device's clock runs four minutes ahead.
		const old = createDevice('old', testRegistry, () => time + 4 * 60_000);
		const current = createDevice('new', testRegistry, () => time);

		old.store.setRow('pets', 'fido', { kind: 'dog' });
		time += 1000;
		current.store.merge(old.store);
		await current.migrator.run('merge');
		current.store.merge(old.store);

		for (const { store } of [old, current]) {
			expect(store.getRow('pets', 'fido')).toEqual({ species: 'dog' });
		}
	});

	it('re-migrates old data that won a merge because of a skewed clock', async () => {
		const start = Date.parse('2026-12-09T10:00:00Z');
		let time = start;
		const old = createDevice('old', testRegistry, () => time + 3 * 60_000);
		const current = createDevice('new', testRegistry, () => time);
		current.store.setRow('pets', 'fido', { kind: 'dog' });
		await current.migrator.run('load');
		const stopWatching = current.migrator.watch();

		// Offline, an older app edits the old cell with a clock that is ahead,
		// so its write is newer than the migration.
		old.store.setRow('pets', 'fido', { kind: 'wolf' });
		time += 1000;
		current.store.merge(old.store);
		await waitForWatch();
		current.store.merge(old.store);

		for (const { store } of [old, current]) {
			expect(store.getRow('pets', 'fido')).toEqual({ species: 'dog' });
		}
		stopWatching();
	});

	describe('edits made while another device still holds old data', () => {
		const start = Date.parse('2026-12-09T10:00:00Z');

		// Both devices hold the same old data. `early` migrates and the user
		// edits there; `late` stays offline and migrates its copy afterwards.
		async function setUp() {
			let time = start;
			const early = createDevice('early', testRegistry, () => time);
			const late = createDevice('late', testRegistry, () => time);
			early.store
				.setRow('pets', 'fido', { kind: 'dog' })
				.setValue('defaultOwner', 'Ada');
			late.store.merge(early.store);

			time += 60_000;
			await early.migrator.run('load');
			time += 60_000;
			const advance = () => (time += 60_000);
			return { advance, early, late };
		}

		it('keeps edits to migrated cells and new rows', async () => {
			const { advance, early, late } = await setUp();
			early.store.setCell('pets', 'fido', 'species', 'wolf');
			early.store.setCell('owners', 'default', 'name', 'Grace');

			advance();
			await late.migrator.run('load');
			late.store.merge(early.store);

			for (const { store } of [early, late]) {
				expect(store.getRow('pets', 'fido')).toEqual({ species: 'wolf' });
				expect(store.getRow('owners', 'default')).toEqual({ name: 'Grace' });
				expect(store.getValues()).toEqual({});
			}
		});

		it('does not bring back rows deleted since', async () => {
			const { advance, early, late } = await setUp();
			early.store.delRow('owners', 'default');

			advance();
			await late.migrator.run('load');
			late.store.merge(early.store);

			for (const { store } of [early, late]) {
				expect(store.hasRow('owners', 'default')).toBe(false);
				expect(store.getValues()).toEqual({});
			}
		});

		it('drops changes that lose against newer data on the device', async () => {
			const { early, late } = await setUp();
			early.store.delRow('owners', 'default');
			// Only the deletion arrives before `late` migrates its old value.
			const [[tables]] = early.store.getMergeableContent();
			late.store.applyMergeableChanges([
				[{ owners: tables.owners }, '', 0],
				[{}, '', 0],
			]);

			await late.migrator.run('merge');
			expect(late.store.hasRow('owners', 'default')).toBe(false);
			expect(late.store.getValues()).toEqual({});

			// Nothing is left to do, so no further copies are taken.
			const backupCount = late.backups.backups.size;
			await late.migrator.run('load');
			expect(late.backups.backups.size).toBe(backupCount);
		});
	});

	describe('revoked migrations', () => {
		// Released with a bug: it takes the wrong cell.
		const buggy: Migration = {
			createdAt: '2026-01-03',
			migrate: (store) => {
				store.forEachRow('pets', (rowId) => {
					const name = store.getCell('pets', rowId, 'name');
					if (name === undefined) return;
					store.setCell('pets', rowId, 'label', 'broken');
					store.delCell('pets', rowId, 'name');
				});
			},
			name: 'name to label',
			tables: ['pets'],
			version: 3,
		};
		const fixed: Migration = {
			...buggy,
			migrate: (store) => {
				store.forEachRow('pets', (rowId) => {
					const name = store.getCell('pets', rowId, 'name');
					if (name === undefined) return;
					store.setCell('pets', rowId, 'label', name);
					store.delCell('pets', rowId, 'name');
				});
			},
			version: 4,
		};

		it('recovers the damaged data from the on-device backup', async () => {
			const store = createMergeableStore('a');
			const backups = createMemoryBackupStorage();
			store.setRow('pets', 'fido', { kind: 'dog', name: 'Fido' });
			store.setRow('pets', 'rex', { kind: 'cat', name: 'Rex' });

			const buggyRelease = createMigrator({
				backups,
				registry: { migrations: [renameKind, moveOwner, buggy] },
				store,
			});
			await buggyRelease.run('load');
			expect(store.getRow('pets', 'fido').label).toBe('broken');

			// The user fixes one label by hand before the fix ships.
			store.setCell('pets', 'rex', 'label', 'Rexy');

			const fixedRelease = createMigrator({
				backups,
				registry: {
					migrations: [renameKind, moveOwner, fixed],
					revokedVersions: [3],
				},
				store,
			});
			expect(await fixedRelease.revertRevokedMigrations()).toBe(1);
			await fixedRelease.run('load');

			expect(store.getRow('pets', 'fido')).toEqual({
				label: 'Fido',
				species: 'dog',
			});
			expect(store.getRow('pets', 'rex')).toEqual({
				label: 'Rexy',
				species: 'cat',
			});
			expect(getDataVersion(store)).toBe(4);

			// A revert only happens once.
			expect(await fixedRelease.revertRevokedMigrations()).toBe(0);
		});

		it('does not bring back rows deleted since the revoked migration ran', async () => {
			const dropLegacy: Migration = {
				createdAt: '2026-01-03',
				migrate: (scratch) => {
					scratch.forEachRow('pets', (rowId) =>
						scratch.delCell('pets', rowId, 'legacy'),
					);
				},
				name: 'drop legacy',
				tables: ['pets'],
				version: 3,
			};
			const store = createMergeableStore('a');
			const backups = createMemoryBackupStorage();
			store.setRow('pets', 'fido', { legacy: 1, name: 'Fido' });
			store.setRow('pets', 'ghost', { legacy: 1 });

			await createMigrator({
				backups,
				registry: { migrations: [renameKind, moveOwner, dropLegacy] },
				store,
			}).run('load');
			expect(store.hasRow('pets', 'ghost')).toBe(false);
			store.delRow('pets', 'fido');

			await createMigrator({
				backups,
				registry: {
					migrations: [renameKind, moveOwner, fixed],
					revokedVersions: [3],
				},
				store,
			}).revertRevokedMigrations();

			// Deleted by the user: stays deleted. Removed by the migration: restored.
			expect(store.hasRow('pets', 'fido')).toBe(false);
			expect(store.getRow('pets', 'ghost')).toEqual({ legacy: 1 });
		});

		it('locks out devices still running the buggy migration', async () => {
			const fixedDevice = createDevice('fixed', {
				migrations: [renameKind, moveOwner, fixed],
				revokedVersions: [3],
			});
			const buggyDevice = createDevice('buggy', {
				migrations: [renameKind, moveOwner, buggy],
			});
			await fixedDevice.migrator.run('load');

			buggyDevice.store.merge(fixedDevice.store);
			fixedDevice.store.setRow('pets', 'fido', { name: 'Fido' });
			buggyDevice.store.merge(fixedDevice.store);

			expect((await buggyDevice.migrator.run('merge')).state).toBe(
				'newer-data',
			);
			expect(buggyDevice.store.getRow('pets', 'fido')).toEqual({
				name: 'Fido',
			});
		});
	});
});
