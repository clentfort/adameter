import type { Migration } from 'tinybase-schema-migrations';

// Copied from the app so this migration keeps working when the app changes.
const TABLE_IDS = {
	PROFILES: 'profiles',
} as const;

export const LEGACY_SHOW_FEEDING_VALUE = 'showFeeding';

/**
 * A global `showFeeding` value used to hide feeding for everyone. Each child
 * now has its own `trackFeeding` and `trackDiapers` switches.
 */
export const feedingTogglePerProfile: Migration = {
	createdAt: '2026-12-09',
	migrate: (store) => {
		const trackFeeding = store.getValue(LEGACY_SHOW_FEEDING_VALUE) !== false;

		store.forEachRow(TABLE_IDS.PROFILES, (profileId) => {
			const profile = store.getRow(TABLE_IDS.PROFILES, profileId);
			if (typeof profile.trackFeeding !== 'boolean') {
				store.setCell(
					TABLE_IDS.PROFILES,
					profileId,
					'trackFeeding',
					trackFeeding,
				);
			}
			if (typeof profile.trackDiapers !== 'boolean') {
				store.setCell(TABLE_IDS.PROFILES, profileId, 'trackDiapers', true);
			}
		});

		store.delValue(LEGACY_SHOW_FEEDING_VALUE);
	},
	name: 'Feeding toggle per profile',
	tables: [TABLE_IDS.PROFILES],
	values: [LEGACY_SHOW_FEEDING_VALUE],
	version: 2,
};
