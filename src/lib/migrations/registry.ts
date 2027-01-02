import type { MigrationRegistry } from 'tinybase-schema-migrations';
import { diaperCostsToPurchases } from './steps/001-diaper-costs-to-purchases';
import { feedingTogglePerProfile } from './steps/002-feeding-toggle-per-profile';
import { feedingSessionType } from './steps/003-feeding-session-type';
import { runningFeedingToActiveSession } from './steps/004-running-feeding-to-active-session';
import { profileScopedTeeth } from './steps/005-profile-scoped-teeth';

/**
 * All data migrations of the app, oldest first. See the README of the
 * `tinybase-schema-migrations` package before adding, deleting or revoking one.
 */
export const MIGRATION_REGISTRY: MigrationRegistry = {
	baselineVersion: 0,
	migrations: [
		diaperCostsToPurchases,
		feedingTogglePerProfile,
		feedingSessionType,
		runningFeedingToActiveSession,
		profileScopedTeeth,
	],
	revokedVersions: [],
};
