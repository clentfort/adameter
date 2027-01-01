import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useProfileFeatures } from '@/hooks/use-profile-features';

const STATISTICS_TABS = ['feeding', 'diapers', 'costs', 'growth'] as const;
export type StatisticsTab = (typeof STATISTICS_TABS)[number];

const TAB_PARAM = 'tab';

/** The tabs of the selected child and the open one, kept in the URL. */
export function useStatisticsTab() {
	const searchParams = useSearchParams();
	const { diapers, feeding } = useProfileFeatures();
	const profiles = useProfilesSnapshot();
	// Costs belong to the household, so any child using diapers is enough.
	const costs =
		profiles.length === 0 || profiles.some((profile) => profile.trackDiapers);

	const tabs = useMemo(() => {
		const isAvailable = { costs, diapers, feeding, growth: true };
		return STATISTICS_TABS.filter((tab) => isAvailable[tab]);
	}, [costs, diapers, feeding]);

	const requestedTab = searchParams.get(TAB_PARAM);
	const tab = tabs.find((item) => item === requestedTab) ?? tabs[0];

	const setTab = useCallback(
		(newTab: StatisticsTab) => {
			const params = new URLSearchParams(searchParams.toString());
			params.set(TAB_PARAM, newTab);
			// Updates useSearchParams without a request, so it works offline.
			window.history.replaceState(null, '', `?${params.toString()}`);
			window.scrollTo({ top: 0 });
		},
		[searchParams],
	);

	return { setTab, tab, tabs };
}
