import type { RunningFeeding, RunningPump } from '@/types/active-session';
import type { Profile } from '@/types/profile';
import { useMemo } from 'react';
import { useTable } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	getFeedingTimerRowId,
	getPumpTimerRowId,
	runningFeedingSchema,
	runningPumpSchema,
} from '@/types/active-session';
import { useProfilesSnapshot } from './use-profile';

/** Live household activity. Tracking preferences affect starting, not finding, a timer. */
export function useCareActivity(): {
	feedings: { profile: Profile; session: RunningFeeding }[];
	pumps: RunningPump[];
} {
	const active = useTable(TABLE_IDS.ACTIVE_SESSIONS);
	const profiles = useProfilesSnapshot();

	return useMemo(() => {
		const feedings = profiles.flatMap((profile) => {
			const row = active[getFeedingTimerRowId(profile.id)];
			// The fixed row id is authoritative. Older rows may omit the owner cell.
			if (!row || (row.profileId !== undefined && row.profileId !== profile.id))
				return [];
			const { data: session } = runningFeedingSchema.safeParse(row);
			return session && Number.isFinite(Date.parse(session.startTime))
				? [{ profile, session }]
				: [];
		});
		// Don't displace the feeds already visible when another one starts.
		feedings.sort(
			(a, b) =>
				Date.parse(a.session.startTime) - Date.parse(b.session.startTime) ||
				a.profile.id.localeCompare(b.profile.id),
		);

		const pumps = (['left', 'right'] as const).flatMap((side) => {
			const { data: pump } = runningPumpSchema.safeParse(
				active[getPumpTimerRowId(side)],
			);
			return pump?.side === side && Number.isFinite(Date.parse(pump.startTime))
				? [pump]
				: [];
		});

		return { feedings, pumps };
	}, [active, profiles]);
}
