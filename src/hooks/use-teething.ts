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

/** Write a preview draft without retargeting it to the currently browsed child. */
export function useUpsertToothForProfile() {
	const store = useStore();
	return (tooth: ToothDraft, profileId: string, originalOwner?: string) => {
		if (!store?.hasRow(TABLE_IDS.PROFILES, profileId)) return false;

		const tableId = TABLE_IDS.TEETHING;
		const id = getToothRowId(profileId, tooth.toothId);
		const sourceId =
			originalOwner && getToothRowId(originalOwner, tooth.toothId);
		if (sourceId) {
			const { data: source } = toothSchema.safeParse({
				...store.getRow(tableId, sourceId),
				id: sourceId,
			});
			if (
				source?.profileId !== originalOwner ||
				source?.toothId !== tooth.toothId ||
				!source.date
			)
				return false;
		}

		if (sourceId !== id) {
			// Clearing is only safe on the original eruption. Creating or moving
			// must not overwrite an existing destination record.
			if (!tooth.date) return false;
			const target = store.getRow(tableId, id);
			if (target.date || target.notes) return 'already-recorded';
			if (target.profileId !== undefined && target.profileId !== profileId)
				return false;
		}

		const row = sanitizeToothForStore({ ...tooth, id, profileId });
		if (!row) return false;
		const deviceId = getDeviceId();

		store.transaction(() => {
			if (sourceId && sourceId !== id && originalOwner) {
				// Keep the scoped cleared row, as Classic does when clearing a tooth.
				// That row prevents a late legacy write from restoring the old eruption.
				store.setRow(tableId, sourceId, {
					deviceId,
					profileId: originalOwner,
					toothId: tooth.toothId,
				});
			}
			store.setRow(tableId, id, { ...row, deviceId });
		});
		return true;
	};
}
