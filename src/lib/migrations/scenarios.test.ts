import type { Content, MergeableStore } from 'tinybase';
import type { MigrationRegistry } from 'tinybase-schema-migrations';
import { createMergeableStore } from 'tinybase';
import {
	createMemoryBackupStorage,
	createMigrator,
	getDataVersion,
} from 'tinybase-schema-migrations';
import { describe, expect, it } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { MIGRATION_REGISTRY } from './registry';

const LEGACY_CONTENT: Content = [
	{
		[TABLE_IDS.DIAPER_CHANGES]: {
			c1: { diaperProductId: 'p1', timestamp: '2026-03-01T10:00:00.000Z' },
			c2: { diaperProductId: 'p1', timestamp: '2026-03-02T10:00:00.000Z' },
		},
		[TABLE_IDS.DIAPER_PRODUCTS]: { p1: { costPerDiaper: 0.3, name: 'A' } },
		[TABLE_IDS.FEEDING_SESSIONS]: {
			f1: {
				breast: 'left',
				durationInSeconds: 300,
				startTime: '2026-03-01T09:00:00.000Z',
			},
		},
		[TABLE_IDS.PROFILES]: { kid: { name: 'Kid' } },
	},
	{
		feedingInProgress: JSON.stringify({
			breast: 'left',
			startTime: '2026-03-01T12:00:00.000Z',
		}),
		showFeeding: false,
	},
];

function createDevice(
	id: string,
	registry: MigrationRegistry = MIGRATION_REGISTRY,
	getNow: () => number = Date.now,
) {
	const store = createMergeableStore(id, getNow);
	const backups = createMemoryBackupStorage();
	const migrator = createMigrator({ backups, registry, store });
	return { backups, migrator, store };
}

/** Simulates closing the app and opening it again from persisted data. */
async function reload(store: MergeableStore, id: string) {
	const device = createDevice(id);
	device.store.setMergeableContent(store.getMergeableContent());
	await device.migrator.run('local-load');
	return device;
}

function waitForWatch() {
	return new Promise((resolve) => setTimeout(resolve, 10));
}

describe('migration scenarios', () => {
	it('1. fresh install: reloading never changes or loses data', async () => {
		let device = createDevice('fresh');
		await device.migrator.run('local-load');
		expect(getDataVersion(device.store)).toBe(5);

		device.store.setRow(TABLE_IDS.PROFILES, 'kid', {
			name: 'Kid',
			trackDiapers: false,
			trackFeeding: true,
		});
		device.store.setRow(TABLE_IDS.FEEDING_SESSIONS, 's1', {
			breast: 'left',
			endTime: '2026-03-01T10:10:00.000Z',
			profileId: 'kid',
			startTime: '2026-03-01T10:00:00.000Z',
			type: 'breast',
		});
		device.store.setRow(TABLE_IDS.DIAPER_PRODUCTS, 'cloth', {
			costPerDiaper: 0.05,
			isReusable: true,
			name: 'Cloth',
		});
		device.store.setValue('currency', 'EUR');
		const created = device.store.getMergeableContent();

		for (let index = 0; index < 3; index++) {
			device = await reload(device.store, 'fresh');
			expect(device.migrator.getStatus().state).toBe('ready');
		}

		expect(device.store.getMergeableContent()).toEqual(created);
		expect(device.backups.backups.size).toBe(0);
	});

	it('2. old local data ends up in the new shape', async () => {
		const device = createDevice('old');
		device.store.setContent(LEGACY_CONTENT);

		await device.migrator.run('local-load');

		const [tables, values] = device.store.getContent();
		expect(values).toEqual({});
		expect(tables[TABLE_IDS.DIAPER_PRODUCTS].p1).toEqual({ name: 'A' });
		expect(tables[TABLE_IDS.DIAPER_PURCHASES]['estimated-p1']).toMatchObject({
			diaperCount: 2,
			totalPrice: 0.6,
		});
		expect(tables[TABLE_IDS.FEEDING_SESSIONS].f1).toMatchObject({
			endTime: '2026-03-01T09:05:00.000Z',
			type: 'breast',
		});
		expect(tables[TABLE_IDS.PROFILES].kid).toMatchObject({
			trackDiapers: true,
			trackFeeding: false,
		});
		expect(tables[TABLE_IDS.ACTIVE_SESSIONS]['feeding:kid']).toBeDefined();
	});

	it('4. devices upgrading the same data offline converge without duplicates', async () => {
		const deviceA = createDevice('device-a');
		const deviceB = createDevice('device-b');
		deviceA.store.setContent(LEGACY_CONTENT);
		deviceB.store.merge(deviceA.store);

		// Both go offline, update the app and migrate independently.
		await deviceA.migrator.run('local-load');
		await deviceB.migrator.run('local-load');
		deviceA.store.merge(deviceB.store);

		expect(deviceA.store.getContent()).toEqual(deviceB.store.getContent());
		const [tables, values] = deviceA.store.getContent();
		expect(Object.keys(tables[TABLE_IDS.DIAPER_PURCHASES])).toEqual([
			'estimated-p1',
		]);
		expect(Object.keys(tables[TABLE_IDS.ACTIVE_SESSIONS])).toEqual([
			'feeding:kid',
		]);
		expect(values).toEqual({});

		// Neither device has anything left to migrate after the sync.
		expect((await deviceA.migrator.run('merge')).state).toBe('ready');
		expect(deviceA.backups.backups.size).toBe(1);
	});

	it('keeps new tooth edits when a late upgrade moves other, newer legacy rows', async () => {
		let time = Date.parse('2027-01-02T10:00:00.000Z');
		const early = createDevice('early', MIGRATION_REGISTRY, () => time);
		const late = createDevice('late', MIGRATION_REGISTRY, () => time);
		early.store.setRow(TABLE_IDS.TEETHING, '71', {
			date: '2024-01-01',
			notes: 'First tooth',
			profileId: 'child',
			toothId: 71,
		});
		late.store.merge(early.store);

		time += 1000;
		await early.migrator.run('local-load');
		early.store.setCell(
			TABLE_IDS.TEETHING,
			'tooth:child:71',
			'notes',
			'Updated',
		);

		time += 1000;
		late.store.setRow(TABLE_IDS.TEETHING, '51', {
			profileId: 'child',
			toothId: 51,
		});
		await late.migrator.run('local-load');
		late.store.merge(early.store);

		expect(late.store.getTable(TABLE_IDS.TEETHING)).toEqual({
			'tooth:child:51': { profileId: 'child', toothId: 51 },
			'tooth:child:71': {
				date: '2024-01-01',
				notes: 'Updated',
				profileId: 'child',
				toothId: 71,
			},
		});
	});

	it('keeps a legacy clear when two copies of the old tooth are moved offline', async () => {
		let time = Date.parse('2027-01-02T10:00:00.000Z');
		const early = createDevice('early', MIGRATION_REGISTRY, () => time);
		const late = createDevice('late', MIGRATION_REGISTRY, () => time);
		early.store.setRow(TABLE_IDS.TEETHING, '71', {
			date: '2024-01-01',
			notes: 'First tooth',
			profileId: 'child',
			toothId: 71,
		});
		late.store.merge(early.store);
		await early.migrator.run('local-load');

		time += 1000;
		late.store.setRow(TABLE_IDS.TEETHING, '71', {
			profileId: 'child',
			toothId: 71,
		});
		await late.migrator.run('local-load');
		late.store.merge(early.store);

		expect(late.store.getTable(TABLE_IDS.TEETHING)).toEqual({
			'tooth:child:71': { profileId: 'child', toothId: 71 },
		});
	});

	it('4b. a device migrating its old copy later keeps edits made elsewhere', async () => {
		let time = Date.parse('2026-12-09T10:00:00.000Z');
		const early = createDevice('early', MIGRATION_REGISTRY, () => time);
		const late = createDevice('late', MIGRATION_REGISTRY, () => time);
		early.store.setContent(LEGACY_CONTENT);
		late.store.merge(early.store);

		time += 60_000;
		await early.migrator.run('local-load');
		time += 60_000;
		early.store.setCell(
			TABLE_IDS.FEEDING_SESSIONS,
			'f1',
			'endTime',
			'2026-03-01T09:20:00.000Z',
		);
		early.store.setCell(TABLE_IDS.PROFILES, 'kid', 'trackFeeding', true);
		early.store.setCell(
			TABLE_IDS.DIAPER_PURCHASES,
			'estimated-p1',
			'totalPrice',
			1,
		);
		early.store.delRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:kid');

		// `late` was offline the whole time and updates the app afterwards.
		time += 60_000;
		await late.migrator.run('local-load');
		late.store.merge(early.store);

		expect(late.store.getContent()).toEqual(early.store.getContent());
		const store = late.store;
		expect(store.getCell(TABLE_IDS.FEEDING_SESSIONS, 'f1', 'endTime')).toBe(
			'2026-03-01T09:20:00.000Z',
		);
		expect(store.getCell(TABLE_IDS.PROFILES, 'kid', 'trackFeeding')).toBe(true);
		expect(
			store.getCell(TABLE_IDS.DIAPER_PURCHASES, 'estimated-p1', 'totalPrice'),
		).toBe(1);
		expect(store.hasRow(TABLE_IDS.ACTIVE_SESSIONS, 'feeding:kid')).toBe(false);
		expect(store.getValues()).toEqual({});
	});

	describe('5. mixed app versions', () => {
		it('re-migrates old-shape data written by an app without migrations', async () => {
			const upgraded = createDevice('upgraded');
			upgraded.store.setContent(LEGACY_CONTENT);
			await upgraded.migrator.run('local-load');
			const stopWatching = upgraded.migrator.watch();

			// An old app (no migration system) receives the upgraded room and
			// writes in its own shape.
			const outdated = createMergeableStore('outdated');
			outdated.merge(upgraded.store);
			outdated.setValue('showFeeding', true);
			outdated.setRow(TABLE_IDS.FEEDING_SESSIONS, 'f2', {
				breast: 'right',
				durationInSeconds: 120,
				startTime: '2026-03-03T09:00:00.000Z',
			});
			outdated.setCell(
				TABLE_IDS.FEEDING_SESSIONS,
				'f1',
				'durationInSeconds',
				60,
			);

			upgraded.store.merge(outdated);
			await waitForWatch();
			outdated.merge(upgraded.store);

			for (const store of [upgraded.store, outdated]) {
				expect(store.getValues()).toEqual({});
				expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'f2')).toEqual({
					breast: 'right',
					endTime: '2026-03-03T09:02:00.000Z',
					startTime: '2026-03-03T09:00:00.000Z',
					type: 'breast',
				});
				expect(
					store.getCell(TABLE_IDS.FEEDING_SESSIONS, 'f1', 'durationInSeconds'),
				).toBeUndefined();
				// Per-child settings are not downgraded by the old global value.
				expect(store.getRow(TABLE_IDS.PROFILES, 'kid').trackFeeding).toBe(
					false,
				);
				expect(getDataVersion(store)).toBe(5);
			}
			stopWatching();
		});

		it('keeps a migrated tooth when an outdated device logs the sibling at its old key', async () => {
			let time = Date.parse('2027-01-02T10:00:00.000Z');
			const upgraded = createDevice('upgraded', MIGRATION_REGISTRY, () => time);
			const outdated = createMergeableStore('outdated', () => time);
			const first = { date: '2024-01-01', profileId: 'child-a', toothId: 71 };
			const second = { date: '2024-02-01', profileId: 'child-b', toothId: 71 };
			upgraded.store.setRow(TABLE_IDS.TEETHING, '71', first);
			outdated.merge(upgraded.store);
			await upgraded.migrator.run('local-load');

			// The outdated device has not seen the version bump yet. TinyBase
			// doesn't rewrite toothId because that cell hasn't changed.
			time += 1000;
			outdated.setRow(TABLE_IDS.TEETHING, '71', second);
			upgraded.store.merge(outdated);
			await upgraded.migrator.run('merge');

			expect(upgraded.store.getTable(TABLE_IDS.TEETHING)).toEqual({
				'tooth:child-a:71': first,
				'tooth:child-b:71': second,
			});
		});

		it('locks an app that does not know the latest migration instead of corrupting data', async () => {
			const upgraded = createDevice('upgraded');
			upgraded.store.setContent(LEGACY_CONTENT);
			await upgraded.migrator.run('local-load');

			const older = createDevice('older', {
				migrations: MIGRATION_REGISTRY.migrations.slice(0, 4),
			});
			older.store.merge(upgraded.store);
			const synced = older.store.getContent();

			expect(await older.migrator.run('merge')).toEqual({
				appVersion: 4,
				dataVersion: 5,
				state: 'newer-data',
			});
			expect(older.store.getContent()).toEqual(synced);
		});
	});

	describe('11. clock skew', () => {
		const NOW = Date.parse('2026-12-09T10:00:00.000Z');

		it('keeps migrated data when the migrating device is behind', async () => {
			let time = NOW;
			const ahead = createDevice(
				'ahead',
				MIGRATION_REGISTRY,
				() => time + 4 * 60_000,
			);
			const behind = createDevice('behind', MIGRATION_REGISTRY, () => time);
			ahead.store.setContent(LEGACY_CONTENT);
			time += 1000;

			behind.store.merge(ahead.store);
			await behind.migrator.run('merge');
			ahead.store.merge(behind.store);

			for (const { store } of [ahead, behind]) {
				expect(store.getValues()).toEqual({});
				expect(store.getRow(TABLE_IDS.FEEDING_SESSIONS, 'f1').type).toBe(
					'breast',
				);
			}
		});

		it('re-migrates old data that wins a merge because its clock is ahead', async () => {
			let time = NOW;
			const behind = createDevice('behind', MIGRATION_REGISTRY, () => time);
			const ahead = createMergeableStore('ahead', () => time + 3 * 60_000);
			behind.store.setContent(LEGACY_CONTENT);
			ahead.merge(behind.store);
			await behind.migrator.run('local-load');
			const stopWatching = behind.migrator.watch();

			// Offline, an old app with a fast clock writes old data, which is
			// newer than the migration by timestamp.
			ahead.setValue('showFeeding', true);
			time += 1000;
			behind.store.merge(ahead);
			await waitForWatch();
			ahead.merge(behind.store);

			for (const store of [ahead, behind.store]) {
				expect(store.getValues()).toEqual({});
				expect(store.getRow(TABLE_IDS.PROFILES, 'kid').trackFeeding).toBe(
					false,
				);
			}
			stopWatching();
		});
	});
});
