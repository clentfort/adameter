import type { DiaperPurchase } from '@/types/diaper-purchase';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { sanitizeDiaperPurchaseForStore } from '@/lib/tinybase-sync/entity-row-schemas';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { createEntityHooks, createRowParser } from './create-entity-hooks';

const toDiaperPurchase = createRowParser(
	diaperPurchaseSchema,
	'diaper purchase',
);

const diaperPurchaseHooks = createEntityHooks<DiaperPurchase>({
	household: true,
	sanitize: sanitizeDiaperPurchaseForStore,
	tableId: TABLE_IDS.DIAPER_PURCHASES,
	toEntity: toDiaperPurchase,
});

export const useUpsertDiaperPurchase = diaperPurchaseHooks.useUpsert;
export const useRemoveDiaperPurchase = diaperPurchaseHooks.useRemove;
export const useDiaperPurchase = diaperPurchaseHooks.useOne;
export const useDiaperPurchasesSnapshot = diaperPurchaseHooks.useSnapshot;
