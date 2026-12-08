import type { Migration } from './types';

// Snapshots, so the migration stays stable when app constants change.
const PROFILES_TABLE_ID = 'profiles';
const SHOW_FEEDING_VALUE_ID = 'showFeeding';

/**
 * Feeding visibility used to be one app-wide `showFeeding` value. It is now
 * tracked per child, together with diapers. Every child inherits the old
 * value; diapers were always shown. Cells that are already set are kept, so
 * concurrent runs on several devices converge.
 */
export const perChildFeatureTogglesMigration: Migration = {
	description: 'Replace the global showFeeding value with per-child toggles.',
	id: '2026-12-08-per-child-feature-toggles',
	migrate(store) {
		let hasChanges = false;

		store.transaction(() => {
			const trackFeeding = store.getValue(SHOW_FEEDING_VALUE_ID) !== false;

			store.forEachRow(PROFILES_TABLE_ID, (profileId) => {
				const row = store.getRow(PROFILES_TABLE_ID, profileId);

				if (typeof row.trackFeeding !== 'boolean') {
					store.setCell(
						PROFILES_TABLE_ID,
						profileId,
						'trackFeeding',
						trackFeeding,
					);
					hasChanges = true;
				}

				if (typeof row.trackDiapers !== 'boolean') {
					store.setCell(PROFILES_TABLE_ID, profileId, 'trackDiapers', true);
					hasChanges = true;
				}
			});

			if (store.hasValue(SHOW_FEEDING_VALUE_ID)) {
				store.delValue(SHOW_FEEDING_VALUE_ID);
				hasChanges = true;
			}
		});

		return hasChanges;
	},
};
