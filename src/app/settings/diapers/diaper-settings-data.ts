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
	ownerId: string | undefined,
	exceptId?: string,
) {
	const normalized = normalizeProductName(name);
	return products.some(
		(product) =>
			product.id !== exceptId &&
			product.profileId === ownerId &&
			normalizeProductName(product.name) === normalized,
	);
}

export function isPurchaseProduct(
	product: DiaperProduct,
	ownerId: string | undefined,
	currentProductId?: string,
) {
	// Let old records keep their existing disposable product, including an archived
	// or mislinked one. A new link must always be to an active product of this owner.
	return (
		!product.isReusable &&
		(product.id === currentProductId ||
			(!product.archived && product.profileId === ownerId))
	);
}

export type SaveIssue = 'duplicate' | 'stale' | 'invalid' | 'has-purchases';

function canCreateForOwner(store: Store, ownerId: string | undefined) {
	return ownerId !== undefined
		? store.hasRow(TABLE_IDS.PROFILES, ownerId)
		: store.getRowCount(TABLE_IDS.PROFILES) === 0;
}

export function savePurchase(
	store: Store,
	purchase: DiaperPurchase,
	intent:
		| { mode: 'add'; newProductName?: string; ownerId: string | undefined }
		| { mode: 'edit'; original: DiaperPurchase },
): SaveIssue | undefined {
	return store.transaction(() => {
		const ownerId =
			intent.mode === 'edit' ? intent.original.profileId : intent.ownerId;
		const existing = readEntity(
			diaperPurchaseSchema,
			purchase.id,
			store.getRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id),
		);
		if (intent.mode === 'edit') {
			if (
				!existing ||
				purchase.id !== intent.original.id ||
				existing.profileId !== ownerId ||
				existing.diaperProductId !== intent.original.diaperProductId
			)
				return 'stale';
		} else if (
			store.hasRow(TABLE_IDS.DIAPER_PURCHASES, purchase.id) ||
			!canCreateForOwner(store, ownerId)
		) {
			return 'stale';
		}

		const purchaseRow = sanitizeDiaperPurchaseForStore({
			...purchase,
			deviceId: existing?.deviceId ?? getDeviceId(),
			// Editing or correcting a migrated estimate must not turn it into cash spending.
			isEstimated: existing?.isEstimated,
			profileId: ownerId,
		});
		if (!purchaseRow || !purchase.id) return 'invalid';

		const { diaperProductId } = purchase;
		if (intent.mode === 'add' && intent.newProductName !== undefined) {
			const name = cleanProductName(intent.newProductName);
			if (store.hasRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId))
				return 'stale';
			if (
				hasDuplicateName(
					readEntities(
						diaperProductSchema,
						store.getTable(TABLE_IDS.DIAPER_PRODUCTS),
					),
					name,
					ownerId,
				)
			)
				return 'duplicate';

			const row = sanitizeDiaperProductForStore({
				deviceId: getDeviceId(),
				id: diaperProductId,
				isReusable: false,
				name,
				profileId: ownerId,
			});
			if (!row) return 'invalid';
			store.setRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId, row);
		} else {
			const product = readEntity(
				diaperProductSchema,
				diaperProductId,
				store.getRow(TABLE_IDS.DIAPER_PRODUCTS, diaperProductId),
			);
			if (
				!product ||
				!isPurchaseProduct(product, ownerId, existing?.diaperProductId)
			)
				return 'invalid';
		}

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
		hasDuplicateName(
			readEntities(
				diaperProductSchema,
				store.getTable(TABLE_IDS.DIAPER_PRODUCTS),
			),
			name,
			ownerId,
			product.id,
		)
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
