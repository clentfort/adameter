import type { Store } from 'tinybase';
import type { BackupStorage, Migrator } from 'tinybase-schema-migrations';
import {
	createIndexedDbBackupStorage,
	createMigrator,
	pruneBackups,
} from 'tinybase-schema-migrations';
import { logger } from '@/lib/logger';
import { MIGRATION_REGISTRY } from './registry';

/** Local-only IndexedDB database with the copies taken before migrations. */
export const MIGRATION_BACKUP_DB_NAME = 'adameter-migration-backups';

export function createAppMigrator(
	store: Store,
	backups: BackupStorage = createIndexedDbBackupStorage(
		MIGRATION_BACKUP_DB_NAME,
	),
): { backups: BackupStorage; migrator: Migrator } {
	const migrator = createMigrator({
		// Prune after every save: old app versions writing old shapes can
		// trigger many runs, each with its own backup.
		backups: {
			...backups,
			save: async (backup) => {
				await backups.save(backup);
				pruneMigrationBackups(backups);
			},
		},
		onError: (error) => logger.error('[MIGRATIONS]', error),
		registry: MIGRATION_REGISTRY,
		store,
	});
	return { backups, migrator };
}

export function pruneMigrationBackups(backups: BackupStorage): void {
	void pruneBackups(backups).catch((error: unknown) =>
		logger.error('[MIGRATIONS] Failed to prune migration backups:', error),
	);
}
