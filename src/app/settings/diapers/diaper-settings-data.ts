import type { Row, Store, Table } from 'tinybase';
import type { ZodType } from 'zod';
import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	sanitizeDiaperProductForStore,
	sanitizeDiaperPurchaseForStore,
} from '@/lib/tinybase-sync/entity-row-schemas';
import { diaperProductSchema } from '@/types/diaper';
import { diaperPurchaseSchema } from '@/types/diaper-purchase';
import { getDeviceId } from '@/utils/device-id';

export function readEntity<T>(schema: ZodType<T>, id: string, row: Row) {
	const result = schema.safeParse({ ...row, id });
	return result.success ? result.data : undefined;
}

export function readEntities<T>(schema: ZodType<T>, table: Table): T[] {
	return Object.entries(table).flatMap(([id, row]) => {
		const entity = readEntity(schema, id, row);
		return entity ? [entity] : [];
	});
}

export function cleanProductName(name: string) {
	return name.trim().replaceAll(/\s+/gu, ' ');
}

export function normalizeProductName(name: string) {
	return cleanProductName(name.normalize('NFKC')).toLowerCase();
}

export function hasDuplicateName(
	products: DiaperProduct[],
	name: string,
	exceptId?: string,
) {
	// Products are one household inventory: a new or renamed product must not reuse
	// another product's name. Existing duplicates stay separate and are never merged.
	const normalized = normalizeProductName(name);
	return products.some(
		(product) =>
			product.id !== exceptId &&
			normalizeProductName(product.name) === normalized,
	);
}

/** Whether one letter was changed, added or left out. */
function isOneLetterApart(a: string, b: string) {
	if (Math.abs(a.length - b.length) > 1) return false;
	if (a.length === b.length) {
		return [...a].filter((letter, index) => letter !== b[index]).length <= 1;
	}
	const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
	const firstDifference = [...shorter].findIndex(
		(letter, index) => letter !== longer[index],
	);
	return (
		firstDifference === -1 ||
		shorter.slice(firstDifference) === longer.slice(firstDifference + 1)
	);
}

/** Matches a search, including one-letter variants, without merging names. */
export function matchesProductName(productName: string, rawQuery: string) {
	const name = normalizeProductName(productName);
	const query = normalizeProductName(rawQuery);
	if (!query || name.includes(query)) return true;
	return query.length >= 4 && isOneLetterApart(name, query);
}

function numbersIn(name: string) {
	return name.match(/\d+/gu)?.join() ?? '';
}

/**
 * The same product entered twice, or once with a typo. Sizes are never typos:
 * every number in the name has to be the same.
 */
export function looksLikeSameProduct(a: DiaperProduct, b: DiaperProduct) {
	if (a.isReusable !== b.isReusable) return false;
	const [nameA, nameB] = [a, b].map(({ name }) => normalizeProductName(name));
	if (nameA === nameB) return true;
	return (
		Math.min(nameA.length, nameB.length) >= 4 &&
		numbersIn(nameA) === numbersIn(nameB) &&
		isOneLetterApart(nameA, nameB)
	);
}

export function isPurchaseProduct(
	product: DiaperProduct,
	currentProductId?: string,
) {
	// Let old records keep their existing disposable product, including an archived
	// one. A new link must always be to an active disposable household product.
	return (
		!product.isReusable &&
		(product.id === currentProductId || !product.archived)
	);
}

export type SaveIssue = 'duplicate' | 'stale' | 'invalid' | 'has-purchases';

function canCreateForOwner(store: Store, ownerId: string | undefined) {
	return ownerId !== undefined
		? store.hasRow(TABLE_IDS.PROFILES, ownerId)
		: store.getRowCount(TABLE_IDS.PROFILES) === 0;
}

function readProducts(store: Store) {
	return readEntities(
		diaperProductSchema,
		store.getTable(TABLE_IDS.DIAPER_PRODUCTS),
	);
}

/**
 * Saves a purchase against the household inventory. `profileId` is compatibility
 * metadata only: Classic lists a product's purchases for the browsed profile, so
 * a receipt takes the profile of its product, and a new product takes the
 * selected profile. It is never asked for or shown in the preview.
 */
export function savePurchase(
	store: Store,
	purchase: DiaperPurchase,
	intent:
		| {
				mode: 'add';
				newProductName?: string;
				selectedProfileId: string | undefined;
		  }
		| { mode: 'edit'; original: DiaperPurchase },
): SaveIssue | undefined {
	return store.transaction(() => {
		const existing = readEntity(
			diaperPurchaseSchema,
			purchase.id,
			store.getRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id),
		);
		if (intent.mode === 'edit') {
			if (
				!existing ||
				purchase.id !== intent.original.id ||
				existing.profileId !== intent.original.profileId ||
				existing.diaperProductId !== intent.original.diaperProductId
			)
				return 'stale';
		} else if (store.hasRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id)) {
			return 'stale';
		}

		const { diaperProductId } = purchase;
		let profileId: string | undefined;
		let newProductRow: Row | null = null;
		if (intent.mode === 'add' && intent.newProductName !== undefined) {
			profileId = intent.selectedProfileId;
			const name = cleanProductName(intent.newProductName);
			if (
				store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId) ||
				!canCreateForOwner(store, profileId)
			)
				return 'stale';
			if (hasDuplicateName(readProducts(store), name)) return 'duplicate';

			newProductRow = sanitizeDiaperProductForStore({
				deviceId: getDeviceId(),
				id: diaperProductId,
				isReusable: false,
				name,
				profileId,
			});
			if (!newProductRow) return 'invalid';
		} else {
			const product = readEntity(
				diaperProductSchema,
				diaperProductId,
				store.getRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId),
			);
			if (!product || !isPurchaseProduct(product, existing?.diaperProductId))
				return 'invalid';
			// An unchanged product keeps the receipt's stored profile (also a legacy
			// unassigned one); a correction follows the target product's profile.
			profileId =
				existing?.diaperProductId === diaperProductId
					? existing.profileId
					: product.profileId;
		}

		const purchaseRow = sanitizeDiaperPurchaseForStore({
			...purchase,
			deviceId: existing?.deviceId ?? getDeviceId(),
			// Editing or correcting a migrated estimate must not turn it into cash spending.
			isEstimated: existing?.isEstimated,
			profileId,
		});
		if (!purchaseRow || !purchase.id) return 'invalid';
		if (newProductRow)
			store.setRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId, newProductRow);
		store.setRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id, purchaseRow);
		return undefined;
	});
}

export function saveProduct(
	store: Store,
	product: DiaperProduct,
	ownerId: string | undefined,
	editing: boolean,
): SaveIssue | undefined {
	const currentRow = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, product.id);
	const existing = readEntity(diaperProductSchema, product.id, currentRow);
	if (
		editing
			? !existing || existing.profileId !== ownerId
			: store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, product.id) ||
				!canCreateForOwner(store, ownerId)
	)
		return 'stale';

	const name = cleanProductName(product.name);
	if (
		name !== existing?.name &&
		hasDuplicateName(readProducts(store), name, product.id)
	)
		return 'duplicate';

	if (
		product.isReusable &&
		!existing?.isReusable &&
		Object.values(store.getTable(TABLE_IDS.DIAPER_PURCHASES)).some(
			(row) => row.diaperProductId === product.id,
		)
	)
		return 'has-purchases';

	const row = sanitizeDiaperProductForStore({
		...product,
		archived: existing?.archived,
		deviceId: existing?.deviceId ?? getDeviceId(),
		name,
		profileId: ownerId,
	});
	if (!row || !product.id) return 'invalid';
	store.setRow(TABLE_IDS.DIAPER_PRODUCTS, product.id, row);
	return undefined;
}

export function setProductArchived(
	store: Store,
	product: DiaperProduct,
	archived: boolean,
) {
	const row = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, product.id);
	if (
		!store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, product.id) ||
		row.profileId !== product.profileId
	)
		return false;
	store.setCell(TABLE_IDS.DIAPER_PRODUCTS, product.id, 'archived', archived);
	return true;
}

export function deletePurchase(store: Store, purchase: DiaperPurchase) {
	const row = store.getRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id);
	if (
		!store.hasRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id) ||
		row.profileId !== purchase.profileId ||
		row.diaperProductId !== purchase.diaperProductId
	)
		return false;
	store.delRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id);
	return true;
}

/**
 * Moves everything recorded for one product to another and removes the first.
 * Returns how to undo it, or `undefined` when the products can't be merged.
 */
export function mergeProducts(
	store: Store,
	sourceId: string,
	targetId: string,
): (() => void) | undefined {
	return store.transaction(() => {
		const sourceRow = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, sourceId);
		const targetRow = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, targetId);
		const source = readEntity(diaperProductSchema, sourceId, sourceRow);
		const target = readEntity(diaperProductSchema, targetId, targetRow);
		if (
			!source ||
			!target ||
			sourceId === targetId ||
			source.isReusable !== target.isReusable
		)
			return undefined;

		const rowsOf = (tableId: string) =>
			Object.entries(store.getTable(tableId)).filter(
				([, row]) => row.diaperProductId === sourceId,
			);
		const purchases = rowsOf(TABLE_IDS.DIAPER_PURCHASES);
		const changes = rowsOf(TABLE_IDS.DIAPER_CHANGES);
		for (const [id] of purchases) {
			store.setPartialRow(TABLE_IDS.DIAPER_PURCHASES, id, {
				diaperProductId: targetId,
				// Classic lists purchases next to a product of the same profile.
				...(target.profileId ? { profileId: target.profileId } : undefined),
			});
		}
		for (const [id] of changes) {
			store.setCell(TABLE_IDS.DIAPER_CHANGES, id, 'diaperProductId', targetId);
		}
		// Keep a cost that was only entered for the product that goes away.
		for (const cell of ['costPerDiaper', 'upfrontCost'] as const) {
			if (target[cell] === undefined && sourceRow[cell] !== undefined)
				store.setCell(
					TABLE_IDS.DIAPER_PRODUCTS,
					targetId,
					cell,
					sourceRow[cell],
				);
		}
		store.delRow(TABLE_IDS.DIAPER_PRODUCTS, sourceId);

		return () => {
			store.transaction(() => {
				store.setRow(TABLE_IDS.DIAPER_PRODUCTS, sourceId, sourceRow);
				if (store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, targetId))
					store.setRow(TABLE_IDS.DIAPER_PRODUCTS, targetId, targetRow);
				// Leave alone what was deleted or changed again in the meantime.
				for (const [tableId, rows] of [
					[TABLE_IDS.DIAPER_PURCHASES, purchases],
					[TABLE_IDS.DIAPER_CHANGES, changes],
				] as const) {
					for (const [id, row] of rows) {
						if (store.getCell(tableId, id, 'diaperProductId') !== targetId)
							continue;
						store.setCell(tableId, id, 'diaperProductId', sourceId);
						if (row.profileId !== undefined)
							store.setCell(tableId, id, 'profileId', row.profileId);
					}
				}
			});
		};
	});
}

/** Removes a product nothing refers to. Anything else can only be archived. */
export function deleteUnusedProduct(store: Store, productId: string) {
	const isUsed = [TABLE_IDS.DIAPER_PURCHASES, TABLE_IDS.DIAPER_CHANGES].some(
		(tableId) =>
			Object.values(store.getTable(tableId)).some(
				(row) => row.diaperProductId === productId,
			),
	);
	if (isUsed) return undefined;
	const row = store.getRow(TABLE_IDS.DIAPER_PRODUCTS, productId);
	store.delRow(TABLE_IDS.DIAPER_PRODUCTS, productId);
	return () => {
		store.setRow(TABLE_IDS.DIAPER_PRODUCTS, productId, row);
	};
}
