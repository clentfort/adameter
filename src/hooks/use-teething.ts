import type { Tooth, ToothDraft } from '@/types/teething';
import { useCallback } from 'react';
import { useStore } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeToothForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { getToothRowId, toothSchema } from '@/types/teething';
import { getDeviceId } from '@/utils/device-id';
import { createEntityHooks, createRowParser } from './create-entity-hooks';
import { useSelectedProfileId } from './use-selected-profile-id';

const toTooth = createRowParser(toothSchema, 'tooth');

const teethingHooks = createEntityHooks<Tooth>({
	sanitize: sanitizeToothForStore,
	tableId: TABLE_IDS.TEETHING,
	toEntity: toTooth,
});

export function useUpsertTooth() {
	const store = useStore();
	const [profileId] = useSelectedProfileId();

	return useCallback(
		(tooth: ToothDraft) => {
			// A form left open while switching children must not change the new child's row.
			if (
				!store ||
				!profileId ||
				(tooth.profileId && tooth.profileId !== profileId)
			) {
				return;
			}

			const id = getToothRowId(profileId, tooth.toothId);
			const row = sanitizeToothForStore({ ...tooth, id, profileId });
			if (row) {
				store.setRow(TABLE_IDS.TEETHING, id, {
					...row,
					deviceId: getDeviceId(),
				});
			}
		},
		[profileId, store],
	);
}
export const useRemoveTooth = teethingHooks.useRemove;
export const useTooth = teethingHooks.useOne;
export const useTeethSnapshot = teethingHooks.useSnapshot;
