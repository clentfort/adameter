import type { Content, Store, Tables } from 'tinybase';
import type { Migration, MigrationRegistry } from './types';

/**
 * Table holding one row per data version any device has written. Rows are
 * only ever added, so the CRDT merge of two devices keeps the highest
 * version, unlike a single value where the last writer would win.
 */
export const VERSION_TABLE_ID = 'migrationVersions';
const VERSION_CELL_ID = 'version';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Migrations older than this may be deleted from the registry. */
export const MIGRATION_RETENTION_DAYS = 31;

export function validateRegistry(registry: MigrationRegistry): void {
	const baseline = registry.baselineVersion ?? 0;
	let previous = baseline;

	for (const migration of registry.migrations) {
		if (!Number.isInteger(migration.version) || migration.version <= previous) {
			throw new Error(
				`Migration "${migration.name}" must have an integer version above ${previous}, got ${migration.version}.`,
			);
		}
		previous = migration.version;
	}

	const latest = getLatestVersion(registry);
	for (const revoked of registry.revokedVersions ?? []) {
		if (registry.migrations.some(({ version }) => version === revoked)) {
			throw new Error(`Revoked migration ${revoked} is still registered.`);
		}
		if (revoked >= latest) {
			throw new Error(
				`Revoked migration ${revoked} needs a fixed migration with a higher version.`,
			);
		}
	}
}

export function getLatestVersion(registry: MigrationRegistry): number {
	const last = registry.migrations.at(-1)?.version ?? 0;
	return Math.max(last, registry.baselineVersion ?? 0);
}

export function isMigrationDeletable(migration: Migration, now: Date): boolean {
	const createdAt = Date.parse(`${migration.createdAt}T00:00:00Z`);
	if (!Number.isFinite(createdAt)) return false;
	return now.getTime() - createdAt > MIGRATION_RETENTION_DAYS * MS_PER_DAY;
}

function getVersionFromTables(tables: Tables): number {
	const rows = tables[VERSION_TABLE_ID] ?? {};
	let version = 0;
	for (const row of Object.values(rows)) {
		const cell = row[VERSION_CELL_ID];
		const candidate = typeof cell === 'number' ? cell : Number(cell);
		if (Number.isInteger(candidate) && candidate > version) {
			version = candidate;
		}
	}
	return version;
}

/** The highest data version written to the store, or 0 for legacy data. */
export function getDataVersion(store: Store): number {
	return getVersionFromTables({
		[VERSION_TABLE_ID]: store.getTable(VERSION_TABLE_ID),
	});
}

export function getContentVersion(content: Content): number {
	return getVersionFromTables(content[0]);
}

export function setDataVersion(store: Store, version: number): void {
	if (getDataVersion(store) >= version) return;
	store.setRow(VERSION_TABLE_ID, String(version), {
		[VERSION_CELL_ID]: version,
	});
}

export class NewerDataVersionError extends Error {
	constructor(
		readonly dataVersion: number,
		readonly appVersion: number,
	) {
		super(
			`Data version ${dataVersion} is newer than the latest known version ${appVersion}.`,
		);
		this.name = 'NewerDataVersionError';
	}
}

export class MigrationFailedError extends Error {
	constructor(
		readonly migration: Pick<Migration, 'name' | 'version'>,
		options: { cause: unknown },
	) {
		super(
			`Migration ${migration.version} "${migration.name}" failed: ${
				options.cause instanceof Error
					? options.cause.message
					: String(options.cause)
			}`,
			options,
		);
		this.name = 'MigrationFailedError';
	}
}
