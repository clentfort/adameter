import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import { differenceInDays } from 'date-fns';

export interface DisposableChange {
	cost: number;
	timestamp: Date;
}

export function isSavedByPotty(
	change: Pick<
		DiaperChange,
		'containsStool' | 'containsUrine' | 'pottyStool' | 'pottyUrine'
	>,
): boolean {
	return (
		Boolean(change.pottyUrine && !change.containsUrine) ||
		Boolean(change.pottyStool && !change.containsStool)
	);
}

export function getDisposableCostPerDiaper(
	product: DiaperProduct | null | undefined,
): number | null {
	if (!product || product.isReusable) return null;
	const cost = product.costPerDiaper;
	if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0)
		return null;
	return cost;
}

export function getDisposableChanges(
	changes: DiaperChange[],
	productById: Map<string, DiaperProduct>,
): DisposableChange[] {
	return changes
		.map((change) => {
			const productId = change.diaperProductId;
			if (!productId) return null;

			const cost = getDisposableCostPerDiaper(productById.get(productId));
			if (cost === null) return null;

			return {
				cost,
				timestamp: new Date(change.timestamp),
			};
		})
		.filter((item): item is DisposableChange => item !== null);
}

// differenceInDays compares local days, including across daylight-saving changes.
function localTime(date: Date) {
	return date.getTime() - date.getTimezoneOffset() * 60_000;
}

export function getDisposableAverages(
	changes: readonly Pick<DiaperChange, 'timestamp'>[],
	disposables: readonly DisposableChange[],
) {
	const targets = changes
		.map(({ timestamp }) => new Date(timestamp))
		.filter((date) => Number.isFinite(date.getTime()))
		.sort((a, b) => localTime(a) - localTime(b));
	const costs = disposables
		.filter(({ timestamp }) => Number.isFinite(timestamp.getTime()))
		.sort((a, b) => localTime(a.timestamp) - localTime(b.timestamp));
	const averages = new Map<number, number>();
	let start = 0;
	let end = 0;
	let sum = 0;
	// Both edges only move forward. Each cost enters and leaves at most once.
	for (const date of targets) {
		while (
			end < costs.length &&
			differenceInDays(costs[end].timestamp, date) <= 7
		) {
			sum += costs[end++].cost;
		}
		while (start < end && differenceInDays(costs[start].timestamp, date) < -7) {
			sum -= costs[start++].cost;
		}
		if (start === end) sum = 0;
		else averages.set(date.getTime(), sum / (end - start));
	}
	return averages;
}
