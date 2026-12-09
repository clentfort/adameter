import type { Store } from 'tinybase';

const LEGACY_MIGRATIONS_TABLE_ID = '_migrations';

// Every migration the app ran before this migration system, by id.
const LEGACY_MIGRATION_IDS = [
	'2026-03-01-rename-diaper-abnormalities-to-notes',
	'2026-03-24-rename-event-description-to-notes',
	'2026-03-07-remove-legacy-json-cells',
	'2026-03-07-normalize-diaper-store-rows',
	'2026-03-07-normalize-entity-store-rows',
	'2026-03-15-cleanup-junk-data',
	'2026-03-25-assign-colors-to-diaper-products',
	'2026-04-01-multi-baby-support',
	'2026-06-05-consolidate-duplicate-profiles',
	'2026-12-05-diaper-costs-to-purchases',
	'2026-12-08-per-child-feature-toggles',
	'2026-12-08-feeding-session-type',
	'2026-12-08-feeding-timer-to-active-sessions',
];

/**
 * App versions released before this migration system run each of their
 * migrations that has no row in `_migrations`. One of them deletes every
 * table and value it doesn't know, such as the data version. Marking all of
 * them as applied keeps those clients from running them on current data.
 *
 * Temporary: delete this file and its call in `tinybase-context.tsx` together
 * with the migrations created on 2026-12-09, one month after release. Rows
 * already written stay in the data.
 */
export function addLegacyMigrationMarkers(store: Store): void {
	const missingIds = LEGACY_MIGRATION_IDS.filter(
		(id) => !store.hasRow(LEGACY_MIGRATIONS_TABLE_ID, id),
	);
	if (missingIds.length === 0) return;
	store.transaction(() => {
		for (const id of missingIds) {
			store.setRow(LEGACY_MIGRATIONS_TABLE_ID, id, { appliedAt: 0 });
		}
	});
}
