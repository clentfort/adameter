import type { Event, EventData } from '@/types/event';
import { nanoid } from 'nanoid';
import { useStore } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeEventForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { eventSchema } from '@/types/event';
import { getDeviceId } from '@/utils/device-id';
import { createEntityHooks, createRowParser } from './create-entity-hooks';

const toEvent = createRowParser(eventSchema, 'event');

const eventHooks = createEntityHooks<Event>({
	sanitize: sanitizeEventForStore,
	tableId: TABLE_IDS.EVENTS,
	toEntity: toEvent,
});

export const useUpsertEvent = eventHooks.useUpsert;
export const useUpsertEventForProfile = eventHooks.useUpsertForProfile;
export const useRemoveEvent = eventHooks.useRemove;
export const useEvent = eventHooks.useOne;
export const useEventsSnapshot = eventHooks.useSnapshot;

/** Each child receives an ordinary, independently editable event row. */
export function useAddEventForProfiles() {
	const store = useStore();
	return (data: EventData, profileIds: readonly string[]): boolean => {
		const targets = Array.from(new Set(profileIds));
		// Validate the full selection against live rows after asynchronous form work.
		if (
			!store ||
			!targets.length ||
			targets.some((profileId) => !store.hasRow(TABLE_IDS.PROFILES, profileId))
		) {
			return false;
		}

		const ids = targets.map(() => nanoid());
		if (
			new Set(ids).size !== ids.length ||
			ids.some((id) => store.hasRow(TABLE_IDS.EVENTS, id))
		) {
			return false;
		}

		const cells = sanitizeEventForStore({ ...data, id: ids[0] });
		if (!cells) return false;
		const deviceId = getDeviceId();
		store.transaction(() => {
			targets.forEach((profileId, index) => {
				store.setRow(TABLE_IDS.EVENTS, ids[index], {
					...cells,
					deviceId,
					profileId,
				});
			});
		});
		return true;
	};
}
