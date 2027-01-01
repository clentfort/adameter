import type { StatisticsExclusion } from '@/types/statistics-exclusion';
import { useMemo } from 'react';
import { useTable } from 'tinybase/ui-react';
import {
	createEntityHooks,
	createRowParser,
} from '@/hooks/create-entity-hooks';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeStatisticsExclusionForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { statisticsExclusionSchema } from '@/types/statistics-exclusion';

const tableId = TABLE_IDS.STATISTICS_EXCLUSIONS;
const toExclusion = createRowParser(
	statisticsExclusionSchema,
	'statistics exclusion',
);

const exclusionHooks = createEntityHooks<StatisticsExclusion>({
	sanitize: sanitizeStatisticsExclusionForStore,
	tableId,
	toEntity: toExclusion,
});

export const useUpsertStatisticsExclusion = exclusionHooks.useUpsert;
export const useRemoveStatisticsExclusion = exclusionHooks.useRemove;

export function useStatisticsExclusions(profileId: string | undefined) {
	const table = useTable(tableId);
	return useMemo(() => {
		if (!profileId) return [];
		return Object.entries(table)
			.filter(([, row]) => row.profileId === profileId)
			.map(([id, row]) => toExclusion(id, row))
			.filter(
				(exclusion): exclusion is StatisticsExclusion => exclusion !== null,
			)
			.sort((a, b) => b.from.localeCompare(a.from) || b.to.localeCompare(a.to));
	}, [table, profileId]);
}
