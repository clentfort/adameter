import type { Table } from 'tinybase';
import type { ZodType } from 'zod';
import { useMemo } from 'react';
import { useTable } from 'tinybase/ui-react';
import { createRowParser } from '@/hooks/create-entity-hooks';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { diaperChangeSchema, diaperProductSchema } from '@/types/diaper';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { createHouseholdFinanceModel } from '../utils/household-finances';

function parseTable<T>(table: Table, schema: ZodType<T>, label: string) {
	const parse = createRowParser(schema, label);
	return Object.entries(table).flatMap(([id, row]) => {
		const result = parse(id, row);
		return result === null ? [] : [result];
	});
}

export function useHouseholdFinances() {
	// The existing snapshot hooks are selected-profile scoped. Household costs
	// read the source tables once rather than changing the selected profile.
	const changesTable = useTable(TABLE_IDS.DIAPER_CHANGES);
	const productsTable = useTable(TABLE_IDS.DIAPER_PRODUCTS);
	const purchasesTable = useTable(TABLE_IDS.DIAPER_PURCHASES);
	const changes = useMemo(
		() => parseTable(changesTable, diaperChangeSchema, 'diaper change'),
		[changesTable],
	);
	const products = useMemo(
		() => parseTable(productsTable, diaperProductSchema, 'diaper product'),
		[productsTable],
	);
	const purchases = useMemo(
		() => parseTable(purchasesTable, diaperPurchaseSchema, 'diaper purchase'),
		[purchasesTable],
	);
	return useMemo(
		() => createHouseholdFinanceModel({ changes, products, purchases }),
		[changes, products, purchases],
	);
}
