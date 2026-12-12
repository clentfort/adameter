import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizePumpingSessionForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { pumpingSessionSchema } from '@/types/pumping';
import { createEntityHooks, createRowParser } from './create-entity-hooks';

const pumpingSessionHooks = createEntityHooks<PumpingSession>({
	household: true,
	sanitize: sanitizePumpingSessionForStore,
	tableId: TABLE_IDS.PUMPING_SESSIONS,
	toEntity: createRowParser(pumpingSessionSchema, 'pumping session'),
});

export const useUpsertPumpingSession = pumpingSessionHooks.useUpsert;
export const useRemovePumpingSession = pumpingSessionHooks.useRemove;
export const usePumpingSession = pumpingSessionHooks.useOne;
export function useLatestPump(side: PumpingSide) {
	return pumpingSessionHooks.useLatest('endTime', 'side', side);
}
