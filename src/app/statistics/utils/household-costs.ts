import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import type { DateRange } from '@/utils/get-range-dates';
import { differenceInCalendarDays, format, max, min } from 'date-fns';
import { filterByRange } from './filter-by-range';

export interface DiaperCosts {
	perDay: number;
	total: number;
	/** Changes left out of the total: their product or its price is missing. */
	unpricedChanges: number;
}

/**
 * Cost of the diapers used in `range`. Averages count every day of the range
 * since the first change ever logged, also those without a change.
 */
export function getDiaperCosts({
	changes,
	now,
	products,
	range,
}: {
	changes: readonly DiaperChange[];
	now: Date;
	products: readonly DiaperProduct[];
	range: DateRange;
}): DiaperCosts {
	const productById = new Map(products.map((product) => [product.id, product]));
	let total = 0;
	let unpricedChanges = 0;

	const changesInRange = filterByRange(changes, range, (c) => c.timestamp);
	for (const change of changesInRange) {
		const product = productById.get(change.diaperProductId ?? '');
		if (product?.costPerDiaper !== undefined) {
			total += product.costPerDiaper;
		} else if (product ? !product.isReusable : usedDiaper(change)) {
			// Cloth diapers without a cost per use have no running cost to add.
			unpricedChanges++;
		}
	}

	const firstChange = changes.reduce(
		(first, change) => Math.min(first, Date.parse(change.timestamp)),
		Number.POSITIVE_INFINITY,
	);
	const days = Number.isFinite(firstChange)
		? differenceInCalendarDays(
				min([range.to, now]),
				max([range.from, firstChange]),
			) + 1
		: 1;

	return { perDay: total / Math.max(1, days), total, unpricedChanges };
}

function usedDiaper(change: DiaperChange): boolean {
	return (
		Boolean(change.diaperProductId) ||
		change.containsStool ||
		change.containsUrine
	);
}

/** What was actually paid for disposable diapers in `range`. */
export function getPurchaseTotal(
	purchases: readonly DiaperPurchase[],
	range: DateRange,
): number {
	// Purchases have a local date without a time.
	const from = format(range.from, 'yyyy-MM-dd');
	const to = format(range.to, 'yyyy-MM-dd');
	return purchases
		.filter(
			({ isEstimated, purchaseDate }) =>
				!isEstimated && purchaseDate >= from && purchaseDate <= to,
		)
		.reduce((sum, purchase) => sum + purchase.totalPrice, 0);
}

/**
 * Average price of a disposable diaper across all purchases of the household.
 * It values every diaper that did not have to be used, so savings are known
 * even when a family stopped using disposables.
 */
export function getDisposableReferencePrice(
	purchases: readonly DiaperPurchase[],
	products: readonly DiaperProduct[],
): number | null {
	// Leaves out purchases that outlived their product, which nobody can edit.
	const disposableIds = new Set(
		products.filter((product) => !product.isReusable).map(({ id }) => id),
	);
	let diapers = 0;
	let price = 0;
	for (const purchase of purchases) {
		if (!disposableIds.has(purchase.diaperProductId)) continue;
		diapers += purchase.diaperCount;
		price += purchase.totalPrice;
	}
	return price > 0 && diapers > 0 ? price / diapers : null;
}
