import type {
	Hlc,
	Id,
	MergeableChanges,
	MergeableContent,
	MergeableStore,
	Store,
} from 'tinybase';
import type { MigrationChanges } from './types';
import { getHlcFunctions } from 'tinybase';

/** What one migration changed while planning, used to find its sources. */
export interface MigrationTouches {
	/** Cells and values, as `getCellKey` and `getValueKey` in `plan.ts`. */
	keys: Set<string>;
	rows: [tableId: Id, rowId: Id][];
	valueIds: Id[];
	version: number;
}

const [, , encodeHlc, decodeHlc] = getHlcFunctions();
const CLIENT_ID_LENGTH = 5;

export function isMergeableStore(store: Store): store is MergeableStore {
	return (
		typeof (store as Partial<MergeableStore>).getMergeableContent ===
			'function' &&
		typeof (store as Partial<MergeableStore>).applyMergeableChanges ===
			'function'
	);
}

/**
 * The next HLC after `hlc`. Keeps its client part, so devices migrating the
 * same data write the same stamps.
 */
export function getHlcAfter(hlc: Hlc): Hlc {
	const [logicalTime, counter] = decodeHlc(hlc);
	return (
		encodeHlc(logicalTime, counter + 1).slice(0, -CLIENT_ID_LENGTH) +
		hlc.slice(-CLIENT_ID_LENGTH)
	);
}

function latest(hlcs: Iterable<Hlc | undefined>): Hlc | undefined {
	let result: Hlc | undefined;
	for (const hlc of hlcs) {
		if (hlc && (result === undefined || hlc > result)) result = hlc;
	}
	return result;
}

function readStamps([[tables], [values]]: MergeableContent) {
	const getCellHlc = (tableId: Id, rowId: Id, cellId: Id) =>
		tables[tableId]?.[0][rowId]?.[0][cellId]?.[1];
	const getValueHlc = (valueId: Id) => values[valueId]?.[1];

	// Only cells that still exist. A deleted cell says nothing about the row.
	const getRowHlc = (tableId: Id, rowId: Id) =>
		latest(
			Object.values(tables[tableId]?.[0][rowId]?.[0] ?? {})
				.filter(([cell]) => cell !== undefined)
				.map(([, hlc]) => hlc),
		);
	const getLiveValueHlc = (valueId: Id) =>
		values[valueId]?.[0] === undefined ? undefined : getValueHlc(valueId);

	return { getCellHlc, getLiveValueHlc, getRowHlc, getValueHlc };
}

/** A stamp just after `base`, unless the existing cell is newer. */
function getStamp(
	base: Hlc | undefined,
	existing: Hlc | undefined,
): { hlc?: Hlc; keep: boolean } {
	if (base === undefined) return { keep: true };
	const hlc = getHlcAfter(base);
	return { hlc, keep: existing === undefined || existing < hlc };
}

/**
 * Gives every change the timestamp of the data it was derived from, instead
 * of the time of the run. A migrated cell then counts as being as old as the
 * old data, so an edit the user made elsewhere after that data was written
 * wins the merge, even when this device migrates its copy later.
 *
 * - A change to an existing row gets a stamp just after the row's newest
 *   cell, and after any value the same migration read and changed.
 * - A new row gets a stamp just after everything its migration changed.
 * - A change with nothing to derive a stamp from keeps no stamp and is
 *   written with the current time.
 *
 * Changes that would lose against newer data on this device, like re-adding
 * a row that was deleted since, are dropped: the merge would ignore them, and
 * the newer data is what the user wants.
 */
export function stampChanges(
	content: MergeableContent,
	changes: MigrationChanges,
	touches: readonly MigrationTouches[],
): MigrationChanges {
	const { getCellHlc, getLiveValueHlc, getRowHlc, getValueHlc } =
		readStamps(content);

	const sources = new Map(
		touches.map(({ rows, valueIds, version }) => {
			const valueHlc = latest(valueIds.map(getLiveValueHlc));
			const rowsHlc = latest(
				rows.map(([tableId, rowId]) => getRowHlc(tableId, rowId)),
			);
			return [version, { all: latest([valueHlc, rowsHlc]), valueHlc }];
		}),
	);

	const cells = changes.cells.flatMap((change) => {
		const source = sources.get(change.version ?? Number.NaN);
		const rowHlc = getRowHlc(change.tableId, change.rowId);
		const base =
			rowHlc === undefined ? source?.all : latest([rowHlc, source?.valueHlc]);
		const { hlc, keep } = getStamp(
			base,
			getCellHlc(change.tableId, change.rowId, change.cellId),
		);
		if (!keep) return [];
		return [hlc === undefined ? change : { ...change, hlc }];
	});

	const values = changes.values.flatMap((change) => {
		const source = sources.get(change.version ?? Number.NaN);
		const { hlc, keep } = getStamp(source?.all, getValueHlc(change.valueId));
		if (!keep) return [];
		return [hlc === undefined ? change : { ...change, hlc }];
	});

	return { cells, values };
}

/** The stamped changes as TinyBase mergeable changes. */
export function toMergeableChanges(
	changes: MigrationChanges,
): MergeableChanges {
	const tables: MergeableChanges[0][0] = {};
	for (const { after, cellId, hlc, rowId, tableId } of changes.cells) {
		if (hlc === undefined) continue;
		const rows = (tables[tableId] ??= [{}])[0];
		const cells = (rows[rowId] ??= [{}])[0];
		cells[cellId] = [after, hlc];
	}

	const values: MergeableChanges[1][0] = {};
	for (const { after, hlc, valueId } of changes.values) {
		if (hlc !== undefined) values[valueId] = [after, hlc];
	}

	return [[tables], [values], 1];
}
