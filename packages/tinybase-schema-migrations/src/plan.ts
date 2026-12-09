import type { Content, Id, Store } from 'tinybase';
import type {
	CellChange,
	MigrationChanges,
	MigrationPlan,
	MigrationRegistry,
	ValueChange,
} from './types';
import { createStore } from 'tinybase';
import {
	getContentVersion,
	getLatestVersion,
	MigrationFailedError,
	NewerDataVersionError,
	setDataVersion,
	VERSION_TABLE_ID,
} from './registry';

interface Scope {
	tableIds: Id[];
	valueIds: Id[];
}

function getScope(registry: MigrationRegistry): Scope {
	const tableIds = new Set<Id>();
	const valueIds = new Set<Id>();
	for (const migration of registry.migrations) {
		for (const tableId of migration.tables) tableIds.add(tableId);
		for (const valueId of migration.values ?? []) valueIds.add(valueId);
	}
	return { tableIds: [...tableIds], valueIds: [...valueIds] };
}

/** Whether a change to these tables or values may need a migration run. */
export function touchesScope(
	registry: MigrationRegistry,
	tableIds: Iterable<Id>,
	valueIds: Iterable<Id>,
): boolean {
	const scope = getScope(registry);
	for (const tableId of tableIds) {
		if (tableId === VERSION_TABLE_ID || scope.tableIds.includes(tableId)) {
			return true;
		}
	}
	for (const valueId of valueIds) {
		if (scope.valueIds.includes(valueId)) return true;
	}
	return false;
}

/**
 * Runs every migration in order on `store`. Returns the versions of the
 * migrations that changed something.
 */
function runMigrations(store: Store, registry: MigrationRegistry): number[] {
	const changedVersions: number[] = [];
	for (const migration of registry.migrations) {
		let changed = false;
		const listenerId = store.addDidFinishTransactionListener(() => {
			const [tables, values] = store.getTransactionChanges();
			changed ||=
				Object.keys(tables).length > 0 || Object.keys(values).length > 0;
		});
		try {
			store.transaction(() => migration.migrate(store));
		} catch (error) {
			throw new MigrationFailedError(migration, { cause: error });
		} finally {
			store.delListener(listenerId);
		}
		if (changed) changedVersions.push(migration.version);
	}
	return changedVersions;
}

function copyScope(source: Store, scope: Scope): Store {
	const scratch = createStore();
	scratch.transaction(() => {
		for (const tableId of scope.tableIds) {
			scratch.setTable(tableId, source.getTable(tableId));
		}
		for (const valueId of scope.valueIds) {
			const value = source.getValue(valueId);
			if (value !== undefined) scratch.setValue(valueId, value);
		}
	});
	return scratch;
}

function diff(source: Store, scratch: Store, scope: Scope): MigrationChanges {
	const cells: CellChange[] = [];
	const values: ValueChange[] = [];

	const tableIds = new Set([...scope.tableIds, ...scratch.getTableIds()]);
	for (const tableId of tableIds) {
		const before = source.getTable(tableId);
		const after = scratch.getTable(tableId);
		const rowIds = new Set([...Object.keys(before), ...Object.keys(after)]);
		for (const rowId of rowIds) {
			const beforeRow = before[rowId] ?? {};
			const afterRow = after[rowId] ?? {};
			const cellIds = new Set([
				...Object.keys(beforeRow),
				...Object.keys(afterRow),
			]);
			for (const cellId of cellIds) {
				if (beforeRow[cellId] !== afterRow[cellId]) {
					cells.push({
						after: afterRow[cellId],
						before: beforeRow[cellId],
						cellId,
						rowId,
						tableId,
					});
				}
			}
		}
	}

	const valueIds = new Set([...scope.valueIds, ...scratch.getValueIds()]);
	for (const valueId of valueIds) {
		const before = source.getValue(valueId);
		const after = scratch.getValue(valueId);
		if (before !== after) values.push({ after, before, valueId });
	}

	return { cells, values };
}

/**
 * Works out what the migrations would change in `store` without touching it.
 * Only the tables and values the migrations declare are copied, so a run on
 * data that is already up to date stays cheap.
 *
 * Throws a MigrationFailedError if a migration throws.
 */
export function planMigrations(
	store: Store,
	registry: MigrationRegistry,
): MigrationPlan {
	const scope = getScope(registry);
	const scratch = copyScope(store, scope);
	const changedVersions = runMigrations(scratch, registry);
	return { changedVersions, changes: diff(store, scratch, scope) };
}

export function hasChanges({ cells, values }: MigrationChanges): boolean {
	return cells.length > 0 || values.length > 0;
}

/** Writes `after` of every change. Call inside a transaction. */
export function applyChanges(store: Store, changes: MigrationChanges): void {
	for (const { after, cellId, rowId, tableId } of changes.cells) {
		if (after === undefined) {
			store.delCell(tableId, rowId, cellId, true);
		} else {
			store.setCell(tableId, rowId, cellId, after);
		}
	}
	for (const { after, valueId } of changes.values) {
		if (after === undefined) {
			store.delValue(valueId);
		} else {
			store.setValue(valueId, after);
		}
	}
}

/**
 * Migrates plain content, for example an imported backup. Throws a
 * NewerDataVersionError if the content was written by a newer app version.
 */
export function migrateContent(
	content: Content,
	registry: MigrationRegistry,
): Content {
	const latest = getLatestVersion(registry);
	const dataVersion = getContentVersion(content);
	if (dataVersion > latest) {
		throw new NewerDataVersionError(dataVersion, latest);
	}

	const store = createStore().setContent(content);
	runMigrations(store, registry);
	setDataVersion(store, latest);
	return store.getContent();
}
