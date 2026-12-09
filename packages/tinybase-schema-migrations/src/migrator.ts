import type { Store } from 'tinybase';
import type {
	BackupStorage,
	CellChange,
	MigrationBackup,
	MigrationChanges,
	MigrationRegistry,
} from './types';
import { applyChanges, hasChanges, planMigrations, touchesScope } from './plan';
import {
	getDataVersion,
	getLatestVersion,
	setDataVersion,
	validateRegistry,
} from './registry';

export type MigrationStatus =
	| { state: 'idle' }
	| { state: 'running' }
	| { dataVersion: number; state: 'ready' }
	| { error: unknown; state: 'failed' }
	| { appVersion: number; dataVersion: number; state: 'newer-data' };

export interface Migrator {
	getStatus(): MigrationStatus;
	/**
	 * Reverts what revoked migrations changed on this device, using the
	 * backups taken before they ran. Cells changed since are left alone.
	 * Returns the number of reverted runs. Call before `run`, which then
	 * applies the fixed migrations to the restored data.
	 */
	revertRevokedMigrations(): Promise<number>;
	/**
	 * Brings the store to the latest data version. Saves a backup before
	 * changing anything. Runs are queued, so concurrent calls are safe.
	 */
	run(reason: string): Promise<MigrationStatus>;
	subscribe(listener: (status: MigrationStatus) => void): () => void;
	/**
	 * Runs again after changes to migrated tables or values, for example data
	 * synced from a device on an older app version. Returns a stop function.
	 */
	watch(): () => void;
}

export interface CreateMigratorOptions {
	backups: BackupStorage;
	now?: () => number;
	/** Called for errors that do not stop the app, like a failed backup update. */
	onError?: (error: unknown) => void;
	registry: MigrationRegistry;
	store: Store;
}

function mergeChanges(
	first: MigrationChanges,
	second: MigrationChanges,
): MigrationChanges {
	return {
		cells: [...first.cells, ...second.cells],
		values: [...first.values, ...second.values],
	};
}

export function createMigrator({
	backups,
	now = Date.now,
	onError,
	registry,
	store,
}: CreateMigratorOptions): Migrator {
	validateRegistry(registry);
	const latestVersion = getLatestVersion(registry);

	let status: MigrationStatus = { state: 'idle' };
	const listeners = new Set<(status: MigrationStatus) => void>();
	let queue: Promise<unknown> = Promise.resolve();
	let isApplying = false;
	let backupCount = 0;

	const setStatus = (next: MigrationStatus): MigrationStatus => {
		status = next;
		for (const listener of listeners) listener(next);
		return next;
	};

	// Our own writes must not trigger another run through `watch`.
	const applyOwn = (actions: () => void) => {
		isApplying = true;
		try {
			store.transaction(actions);
		} finally {
			isApplying = false;
		}
	};

	const checkNewerData = (): MigrationStatus | undefined => {
		const dataVersion = getDataVersion(store);
		return dataVersion > latestVersion
			? setStatus({
					appVersion: latestVersion,
					dataVersion,
					state: 'newer-data',
				})
			: undefined;
	};

	const runOnce = async (reason: string): Promise<MigrationStatus> => {
		const newer = checkNewerData();
		if (newer) return newer;
		if (status.state !== 'ready') setStatus({ state: 'running' });

		const fromVersion = getDataVersion(store);
		try {
			const plan = planMigrations(store, registry);
			if (!hasChanges(plan.changes)) {
				if (fromVersion < latestVersion) {
					applyOwn(() => setDataVersion(store, latestVersion));
				}
				return setStatus({ dataVersion: latestVersion, state: 'ready' });
			}

			const createdAt = now();
			const backup: MigrationBackup = {
				changes: plan.changes,
				content: store.getContent(),
				createdAt,
				fromVersion,
				id: `${createdAt}-${(backupCount += 1)}-${Math.random().toString(36).slice(2, 8)}`,
				reason,
				toVersion: latestVersion,
				versions: plan.changedVersions,
			};
			// Never change data without the on-device copy.
			await backups.save(backup);

			const newerAfterBackup = checkNewerData();
			if (newerAfterBackup) return newerAfterBackup;

			// The store may have changed while the backup was written, so plan
			// again and apply synchronously.
			const finalPlan = planMigrations(store, registry);
			applyOwn(() => {
				applyChanges(store, finalPlan.changes);
				setDataVersion(store, latestVersion);
			});

			if (JSON.stringify(finalPlan.changes) !== JSON.stringify(plan.changes)) {
				const versions = [
					...new Set([...plan.changedVersions, ...finalPlan.changedVersions]),
				];
				await backups
					.save({
						...backup,
						changes: mergeChanges(plan.changes, finalPlan.changes),
						versions,
					})
					.catch((error: unknown) => onError?.(error));
			}

			return setStatus({ dataVersion: latestVersion, state: 'ready' });
		} catch (error) {
			return setStatus({ error, state: 'failed' });
		}
	};

	const enqueue = <Result>(task: () => Promise<Result>): Promise<Result> => {
		const result = queue.then(task, task);
		queue = result.catch(() => undefined);
		return result;
	};

	// A missing row was either removed by the run itself (every cell it had
	// was deleted) or deleted by someone since. Only the first is restored.
	const wasDeletedSince = (backup: MigrationBackup, changes: CellChange[]) => {
		const { rowId, tableId } = changes[0];
		if (store.hasRow(tableId, rowId)) return false;
		const rowBefore = backup.content[0][tableId]?.[rowId] ?? {};
		return !Object.keys(rowBefore).every((cellId) =>
			changes.some(
				(change) => change.cellId === cellId && change.after === undefined,
			),
		);
	};

	// Rows are reverted as a whole, and only if no cell the run changed was
	// edited since. A row someone fixed or deleted by hand stays as it is.
	const revertBackup = (backup: MigrationBackup) => {
		const rows = new Map<string, CellChange[]>();
		for (const change of backup.changes.cells) {
			const key = JSON.stringify([change.tableId, change.rowId]);
			rows.set(key, [...(rows.get(key) ?? []), change]);
		}

		applyOwn(() => {
			for (const changes of rows.values()) {
				if (wasDeletedSince(backup, changes)) continue;
				const isUnchanged = changes.every(
					({ after, cellId, rowId, tableId }) =>
						store.getCell(tableId, rowId, cellId) === after,
				);
				if (!isUnchanged) continue;
				for (const { before, cellId, rowId, tableId } of changes.reverse()) {
					if (before === undefined) {
						store.delCell(tableId, rowId, cellId, true);
					} else {
						store.setCell(tableId, rowId, cellId, before);
					}
				}
			}
			for (const { after, before, valueId } of [
				...backup.changes.values,
			].reverse()) {
				if (store.getValue(valueId) !== after) continue;
				if (before === undefined) {
					store.delValue(valueId);
				} else {
					store.setValue(valueId, before);
				}
			}
		});
	};

	return {
		getStatus: () => status,
		revertRevokedMigrations: () =>
			enqueue(async () => {
				const revoked = new Set(registry.revokedVersions ?? []);
				if (revoked.size === 0) return 0;

				const affected = (await backups.list())
					.filter(
						(backup) =>
							backup.revertedAt === undefined &&
							backup.versions.some((version) => revoked.has(version)),
					)
					.sort((a, b) => b.createdAt - a.createdAt);

				for (const backup of affected) {
					revertBackup(backup);
					await backups.save({ ...backup, revertedAt: now() });
				}
				return affected.length;
			}),
		run: (reason) => enqueue(() => runOnce(reason)),
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		watch: () => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const listenerId = store.addDidFinishTransactionListener(() => {
				if (isApplying || timer) return;
				const [tables, values] = store.getTransactionChanges();
				if (!touchesScope(registry, Object.keys(tables), Object.keys(values))) {
					return;
				}
				timer = setTimeout(() => {
					timer = undefined;
					void enqueue(() => runOnce('change'));
				}, 0);
			});
			return () => {
				if (timer) clearTimeout(timer);
				store.delListener(listenerId);
			};
		},
	};
}
