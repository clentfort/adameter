import type { Migration } from './types';
import { createStore } from 'tinybase';
import { describe, expect, it } from 'vitest';
import { migrateContent, planMigrations } from './plan';
import {
	MigrationFailedError,
	NewerDataVersionError,
	VERSION_TABLE_ID,
} from './registry';
import { renameKind, testRegistry } from './test-migrations';

describe('planMigrations', () => {
	it('lists the changes without touching the store', () => {
		const store = createStore()
			.setRow('pets', 'fido', { kind: 'dog' })
			.setValue('defaultOwner', 'Ada');
		const before = store.getContent();

		const plan = planMigrations(store, testRegistry);

		expect(store.getContent()).toEqual(before);
		expect(plan.changedVersions).toEqual([1, 2]);
		expect(plan.changes.cells).toEqual(
			expect.arrayContaining([
				{
					after: undefined,
					before: 'dog',
					cellId: 'kind',
					rowId: 'fido',
					tableId: 'pets',
					version: 1,
				},
				{
					after: 'dog',
					before: undefined,
					cellId: 'species',
					rowId: 'fido',
					tableId: 'pets',
					version: 1,
				},
				{
					after: 'Ada',
					before: undefined,
					cellId: 'name',
					rowId: 'default',
					tableId: 'owners',
					version: 2,
				},
			]),
		);
		expect(plan.changes.values).toEqual([
			{ after: undefined, before: 'Ada', valueId: 'defaultOwner', version: 2 },
		]);
	});

	it('finds nothing to do for data in the new shape', () => {
		const store = createStore()
			.setRow('pets', 'fido', { species: 'dog' })
			.setRow('owners', 'default', { name: 'Ada' });

		const plan = planMigrations(store, testRegistry);

		expect(plan.changedVersions).toEqual([]);
		expect(plan.changes).toEqual({ cells: [], values: [] });
	});

	it('only copies the declared tables and values', () => {
		const seen: string[] = [];
		const spy: Migration = {
			createdAt: '2026-01-01',
			migrate: (store) => seen.push(...store.getTableIds()),
			name: 'spy',
			tables: ['pets'],
			version: 1,
		};
		const store = createStore()
			.setRow('pets', 'fido', { kind: 'dog' })
			.setRow('unrelated', 'r1', { a: 1 });

		planMigrations(store, { migrations: [spy] });

		expect(seen).toEqual(['pets']);
	});

	it('wraps errors of a throwing migration', () => {
		const broken: Migration = {
			...renameKind,
			migrate: (store) => {
				store.setCell('pets', 'fido', 'species', 'dog');
				throw new Error('boom');
			},
		};
		const store = createStore().setRow('pets', 'fido', { kind: 'dog' });

		expect(() => planMigrations(store, { migrations: [broken] })).toThrow(
			MigrationFailedError,
		);
		expect(store.getRow('pets', 'fido')).toEqual({ kind: 'dog' });
	});
});

describe('migrateContent', () => {
	it('migrates content and stamps the latest version', () => {
		const content = migrateContent(
			[{ pets: { fido: { kind: 'dog' } } }, { defaultOwner: 'Ada' }],
			testRegistry,
		);

		expect(content).toEqual([
			{
				owners: { default: { name: 'Ada' } },
				pets: { fido: { species: 'dog' } },
				[VERSION_TABLE_ID]: { '2': { version: 2 } },
			},
			{},
		]);
	});

	it('rejects content written by a newer app version', () => {
		expect(() =>
			migrateContent(
				[{ [VERSION_TABLE_ID]: { '3': { version: 3 } } }, {}],
				testRegistry,
			),
		).toThrow(NewerDataVersionError);
	});

	it('runs the remaining migrations on data older than the baseline', () => {
		// Migration 1 was deleted: its old shape stays as it is, migration 2
		// still runs, and nothing is thrown away.
		const content = migrateContent(
			[{ pets: { fido: { kind: 'dog' } } }, { defaultOwner: 'Ada' }],
			{ baselineVersion: 1, migrations: [testRegistry.migrations[1]] },
		);

		expect(content[0].pets).toEqual({ fido: { kind: 'dog' } });
		expect(content[0].owners).toEqual({ default: { name: 'Ada' } });
		expect(content[0][VERSION_TABLE_ID]).toEqual({ '2': { version: 2 } });
	});
});
