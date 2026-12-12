export {
	createIndexedDbBackupStorage,
	createMemoryBackupStorage,
	DEFAULT_BACKUP_MAX_AGE_DAYS,
	DEFAULT_BACKUP_MAX_COUNT,
	pruneBackups,
} from './backup-storage';
export type {
	CreateMigratorOptions,
	MigrationStatus,
	Migrator,
} from './migrator';
export { createMigrator } from './migrator';
export {
	applyChanges,
	hasChanges,
	migrateContent,
	planMigrations,
} from './plan';
export {
	getContentVersion,
	getDataVersion,
	getLatestVersion,
	isMigrationDeletable,
	MIGRATION_RETENTION_DAYS,
	MigrationFailedError,
	NewerDataVersionError,
	setDataVersion,
	validateRegistry,
	VERSION_TABLE_ID,
} from './registry';
export type {
	BackupStorage,
	CellChange,
	Migration,
	MigrationBackup,
	MigrationChanges,
	MigrationPlan,
	MigrationRegistry,
	ValueChange,
} from './types';
