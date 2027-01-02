import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import type { DateRange } from '@/utils/get-range-dates';
import { addDays, differenceInCalendarDays, subDays } from 'date-fns';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { getPurchaseAverages } from '@/utils/diaper-purchase-averages';

interface HouseholdRows {
	changes: readonly DiaperChange[];
	products: readonly DiaperProduct[];
	purchases: readonly DiaperPurchase[];
}

interface UsageEstimate {
	priced: number;
	total: number;
	unpriced: number;
}

function isKnownCost(value: number | undefined): value is number {
	return value !== undefined && Number.isFinite(value) && value >= 0;
}

function addUse(estimate: UsageEstimate, cost: number | undefined) {
	if (isKnownCost(cost)) {
		estimate.priced++;
		estimate.total += cost;
	} else {
		estimate.unpriced++;
	}
}

/** Resolve IDs, never names. Archived products are still valid references. */
export function createHouseholdFinanceModel(rows: HouseholdRows) {
	const changes = [
		...new Map(rows.changes.map((row) => [row.id, row])).values(),
	];
	const products = new Map(rows.products.map((row) => [row.id, row]));
	const purchases = [
		...new Map(rows.purchases.map((row) => [row.id, row])).values(),
	];
	const disposablePurchases = purchases.filter(
		({ diaperProductId }) =>
			products.get(diaperProductId)?.isReusable === false,
	);
	const averages = getPurchaseAverages(disposablePurchases);
	const { totalCount, totalPrice } = disposablePurchases.reduce(
		(sum, purchase) => ({
			totalCount: sum.totalCount + purchase.diaperCount,
			totalPrice: sum.totalPrice + purchase.totalPrice,
		}),
		{ totalCount: 0, totalPrice: 0 },
	);

	return {
		averages,
		changes,
		products,
		purchases,
		referencePrice: totalCount > 0 ? totalPrice / totalCount : null,
	};
}

type FinanceModel = ReturnType<typeof createHouseholdFinanceModel>;

// Keep floating point residue from turning exact break-even into a tiny deficit.
function normalizeBalance(value: number) {
	return Math.abs(value) < 1e-9 ? 0 : value;
}

export function getPeriodFinances(
	{ averages, changes, products, purchases }: FinanceModel,
	{ from, to }: DateRange,
) {
	const estimate = { priced: 0, total: 0, unpriced: 0 };
	const byOwner = new Map<string | undefined, UsageEstimate>();
	const byProduct = new Map<string | undefined, UsageEstimate>();
	for (const change of changes) {
		const time = Date.parse(change.timestamp);
		if (!(time >= from.getTime() && time <= to.getTime())) continue;
		const id = change.diaperProductId;
		// Dry changes can use a diaper too; only exclude unlinked potty-only logs.
		if (
			!id &&
			!change.diaperBrand &&
			!change.containsUrine &&
			!change.containsStool &&
			(change.pottyUrine || change.pottyStool)
		)
			continue;
		const product = id ? products.get(id) : undefined;
		const cost = product?.isReusable
			? product.costPerDiaper
			: product && averages.get(product.id);
		const ownerEstimate = byOwner.get(change.profileId) ?? {
			priced: 0,
			total: 0,
			unpriced: 0,
		};
		addUse(estimate, cost);
		addUse(ownerEstimate, cost);
		byOwner.set(change.profileId, ownerEstimate);
		const productEstimate = byProduct.get(product?.id) ?? {
			priced: 0,
			total: 0,
			unpriced: 0,
		};
		addUse(productEstimate, cost);
		byProduct.set(product?.id, productEstimate);
	}

	const firstDay = dateToDateInputValue(from);
	const lastDay = dateToDateInputValue(to);
	let actualTotal = 0;
	let actualCount = 0;
	for (const { isEstimated, purchaseDate, totalPrice } of purchases) {
		if (isEstimated || purchaseDate < firstDay || purchaseDate > lastDay)
			continue;
		actualCount++;
		actualTotal += totalPrice;
	}

	return { actualCount, actualTotal, byOwner, byProduct, estimate };
}

export function getAllTimeClothFinances(
	{ changes, products, referencePrice }: FinanceModel,
	now: Date,
) {
	const cloth = [...products.values()].filter((product) => product.isReusable);
	if (!cloth.length) return null;

	let upfrontTotal = 0;
	let unpricedStashes = 0;
	for (const { upfrontCost } of cloth) {
		if (isKnownCost(upfrontCost)) upfrontTotal += upfrontCost;
		else unpricedStashes++;
	}

	const usage = { priced: 0, total: 0, unpriced: 0 };
	const earnings: { amount: number; time: number }[] = [];
	for (const { diaperProductId, timestamp } of changes) {
		const product = diaperProductId ? products.get(diaperProductId) : undefined;
		const time = Date.parse(timestamp);
		if (!product?.isReusable || !Number.isFinite(time) || time > now.getTime())
			continue;
		addUse(usage, product.costPerDiaper);
		if (referencePrice !== null && isKnownCost(product.costPerDiaper)) {
			earnings.push({ amount: referencePrice - product.costPerDiaper, time });
		}
	}

	const uses = usage.priced + usage.unpriced;
	const avoided = referencePrice === null ? null : referencePrice * uses;
	const balance =
		avoided === null || unpricedStashes || usage.unpriced
			? null
			: normalizeBalance(avoided - usage.total - upfrontTotal);

	let breakEven = null;
	let projection = null;
	if (balance !== null && upfrontTotal > 0 && earnings.length > 0) {
		earnings.sort((a, b) => a.time - b.time);
		if (balance >= 0) {
			let remaining = upfrontTotal;
			for (const { amount, time } of earnings) {
				remaining -= amount;
				if (normalizeBalance(remaining) <= 0) {
					breakEven ??= new Date(time);
				} else {
					// A later expensive use can take the balance below break-even again.
					breakEven = null;
				}
			}
		} else {
			const days = Math.min(
				30,
				differenceInCalendarDays(now, earnings[0].time) + 1,
			);
			const since = subDays(now, 30).getTime();
			const earned = earnings.reduce(
				(sum, { amount, time }) => (time > since ? sum + amount : sum),
				0,
			);
			const daysLeft = Math.ceil((-balance * days) / earned);
			if (days >= 7 && earned > 0 && daysLeft <= 3650)
				projection = addDays(now, daysLeft);
		}
	}

	return {
		avoided,
		balance,
		breakEven,
		projection,
		stashes: cloth.length,
		unpricedStashes,
		upfrontTotal,
		usage,
		uses,
	};
}
