import type { Profile } from '@/types/profile';
import type { Breast } from './use-feeding-controls';
import { useTable } from 'tinybase/ui-react';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	getFeedingTimerRowId,
	runningFeedingSchema,
} from '@/types/active-session';

/** Which breast another child is drinking from right now. */
export function useNursingSiblings(): Partial<Record<Breast, Profile>> {
	const activeSessions = useTable(TABLE_IDS.ACTIVE_SESSIONS);
	const profiles = useProfilesSnapshot();
	const [selectedProfileId] = useSelectedProfileId();

	const nursing: Partial<Record<Breast, Profile>> = {};
	for (const profile of profiles) {
		if (profile.id === selectedProfileId) continue;
		const row = activeSessions[getFeedingTimerRowId(profile.id)];
		const feeding = row && runningFeedingSchema.safeParse(row).data;
		if (feeding?.type === 'breast') nursing[feeding.breast] = profile;
	}
	return nursing;
}
