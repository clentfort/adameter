import { useMemo } from 'react';
import { useStore, useTable } from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { feedingSessionSchema } from '@/types/feeding';
import { pumpingSessionSchema } from '@/types/pumping';

type Breast = 'left' | 'right';

interface BreastUse {
	breast: Breast;
	endTime: string;
}

function getBreastUses(
	feedingTable: Record<string, Record<string, unknown>>,
	pumpingTable: Record<string, Record<string, unknown>>,
): BreastUse[] {
	const uses: BreastUse[] = [];

	for (const [id, row] of Object.entries(feedingTable)) {
		const result = feedingSessionSchema.safeParse({ ...row, id });
		if (result.success && result.data.type === 'breast') {
			uses.push(result.data);
		}
	}

	for (const [id, row] of Object.entries(pumpingTable)) {
		const result = pumpingSessionSchema.safeParse({ ...row, id });
		// Pumping both sides empties both, so it doesn't favour either.
		if (result.success && result.data.side !== 'both') {
			uses.push({ breast: result.data.side, endTime: result.data.endTime });
		}
	}

	return uses;
}

/**
 * The breast to use next, for feeding or pumping. It alternates from the
 * breast used last by any child or by single-side pumping; bottles and
 * pumping both sides don't count.
 */
export function useNextBreast(): Breast {
	const store = useStore()!;
	const feedingTable = useTable(TABLE_IDS.FEEDING_SESSIONS, store);
	const pumpingTable = useTable(TABLE_IDS.PUMPING_SESSIONS, store);

	return useMemo(() => {
		const latest = getBreastUses(feedingTable, pumpingTable).reduce<
			BreastUse | undefined
		>(
			(latest, use) => (!latest || use.endTime > latest.endTime ? use : latest),
			undefined,
		);

		if (!latest) return 'left';
		return latest.breast === 'left' ? 'right' : 'left';
	}, [feedingTable, pumpingTable]);
}
