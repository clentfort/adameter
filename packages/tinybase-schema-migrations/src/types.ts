import type { Cell, Content, Id, Store, Value } from 'tinybase';

/**
 * A single data migration.
 *
 * Migrations must be idempotent: running one on data that is already in the
 * new shape must not change anything. They run on every load, merge and
 * import, so data written later by devices on older app versions is
 * converted as well.
 *
 * Migrations must also be deterministic: two devices migrating the same data
 * independently must write the same cells, so the CRDT merge of both results
 * has no duplicates. Derive new row ids from the data, never from random ids
 * or the current time.
 */
export interface Migration {
	/** Date the migration was added (`yyyy-MM-dd`). Used for deletion rules. */
	readonly createdAt: string;
	/**
	 * Runs on a scratch store that holds the declared tables and values.
	 * When moving a row to a new id in the same table, report the source so
	 * only that row's cell stamps (including deletions) follow the move.
	 */
	readonly migrate: (
		store: Store,
		trackRowSource?: (tableId: Id, rowId: Id, sourceRowId: Id) => void,
	) => void;
	readonly name: string;
	/** Every table the migration reads or writes. */
	readonly tables: readonly Id[];
	/** Every value the migration reads or writes. */
	readonly values?: readonly Id[];
	/** Unique, ascending positive integer. The data version it produces. */
	readonly version: number;
}

export interface MigrationRegistry {
	/**
	 * The highest version whose migration was deleted. Keeps the app's data
	 * version stable when old migrations are removed.
	 */
	readonly baselineVersion?: number;
	readonly migrations: readonly Migration[];
	/**
	 * Versions of released migrations that turned out to be buggy. Changes
	 * they made are reverted from the on-device backups. Their code is removed
	 * from `migrations` and a fixed migration is added with a new version.
	 */
	readonly revokedVersions?: readonly number[];
}

/** One cell or value changed by a migration run. */
export type CellChange = {
	after?: Cell;
	before?: Cell;
	cellId: Id;
	/**
	 * Timestamp the change is written with in a MergeableStore. Derived from
	 * the data it came from, so later edits made elsewhere win the merge.
	 */
	hlc?: string;
	rowId: Id;
	tableId: Id;
	/** The migration that made the change. */
	version?: number;
};

export type ValueChange = {
	after?: Value;
	before?: Value;
	hlc?: string;
	valueId: Id;
	version?: number;
};

export interface MigrationChanges {
	cells: CellChange[];
	values: ValueChange[];
}

export interface MigrationPlan {
	/** Versions of the migrations that changed something. */
	changedVersions: number[];
	changes: MigrationChanges;
}

/** The on-device copy taken before a migration run changed data. */
export interface MigrationBackup {
	/** The changes the run applied, used to revert revoked migrations. */
	changes: MigrationChanges;
	/** All data as it was before the run. */
	content: Content;
	createdAt: number;
	fromVersion: number;
	id: string;
	reason: string;
	revertedAt?: number;
	toVersion: number;
	versions: number[];
}

export interface BackupStorage {
	delete(id: string): Promise<void>;
	list(): Promise<MigrationBackup[]>;
	save(backup: MigrationBackup): Promise<void>;
}
