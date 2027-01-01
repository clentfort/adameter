import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import { addDays, differenceInCalendarDays, subDays } from 'date-fns';

const PACE_WINDOW_DAYS = 30;
// A few days of use say little about the pace of the coming months.
const MIN_PACE_DAYS = 7;
// Beyond this, a date would only pretend to know. Also rules out rounding noise.
const MAX_FORECAST_DAYS = 10 * 365;

export interface ClothInvestment {
	/** Estimated price of the disposables that cloth diapers replaced. */
	avoidedCost: number | null;
	breakEvenDate: Date | null;
	/** Continues the pace of the last 30 days. */
	estimatedBreakEvenDate: Date | null;
	hasUnknownRunningCost: boolean;
	hasUnknownUpfrontCost: boolean;
	/** Avoided cost minus running and upfront cost, or null if unknown. */
	netSavings: number | null;
	/** Avoided cost minus running cost: what the purchase has earned back. */
	recouped: number | null;
	runningCost: number;
	upfrontCost: number;
	uses: number;
}

interface ClothInvestmentOptions {
	/** Changes of all children: the household bought the diapers only once. */
	changes: readonly DiaperChange[];
	now: Date;
	products: readonly DiaperProduct[];
	/** Average price of a disposable diaper, or null if unknown. */
	referencePrice: number | null;
}

function isKnownCost(cost: number | undefined): cost is number {
	return cost !== undefined && Number.isFinite(cost) && cost >= 0;
}

function getRunningCost({ costPerDiaper }: DiaperProduct): number {
	return isKnownCost(costPerDiaper) ? costPerDiaper : 0;
}

function getUses(
	changes: readonly DiaperChange[],
	clothById: Map<string, DiaperProduct>,
) {
	return changes
		.flatMap((change) => {
			const product = clothById.get(change.diaperProductId ?? '');
			const time = Date.parse(change.timestamp);
			return product && Number.isFinite(time) ? [{ product, time }] : [];
		})
		.sort((a, b) => a.time - b.time);
}

function estimateBreakEven(
	earnings: readonly { earned: number; time: number }[],
	remaining: number,
	now: Date,
): Date | null {
	const windowStart = subDays(now, PACE_WINDOW_DAYS).getTime();
	const days = Math.min(
		PACE_WINDOW_DAYS,
		differenceInCalendarDays(now, earnings[0].time) + 1,
	);
	if (days < MIN_PACE_DAYS) return null;

	const earned = earnings
		.filter(({ time }) => time > windowStart && time <= now.getTime())
		.reduce((sum, item) => sum + item.earned, 0);
	const daysLeft = Math.ceil(remaining / (earned / days));
	return earned > 0 && daysLeft <= MAX_FORECAST_DAYS
		? addDays(now, daysLeft)
		: null;
}

/** Whether the household's cloth diapers have paid off yet. */
export function getClothInvestment({
	changes,
	now,
	products,
	referencePrice,
}: ClothInvestmentOptions): ClothInvestment | null {
	const cloth = products.filter((product) => product.isReusable);
	if (cloth.length === 0) return null;

	const uses = getUses(
		changes,
		new Map(cloth.map((product) => [product.id, product])),
	);

	const upfrontCost = cloth.reduce(
		(sum, product) =>
			sum + (isKnownCost(product.upfrontCost) ? product.upfrontCost : 0),
		0,
	);
	const runningCost = uses.reduce(
		(sum, { product }) => sum + getRunningCost(product),
		0,
	);
	const result: ClothInvestment = {
		avoidedCost: null,
		breakEvenDate: null,
		estimatedBreakEvenDate: null,
		hasUnknownRunningCost: uses.some(
			({ product }) => !isKnownCost(product.costPerDiaper),
		),
		hasUnknownUpfrontCost: cloth.some(
			(product) => !isKnownCost(product.upfrontCost),
		),
		netSavings: null,
		recouped: null,
		runningCost,
		upfrontCost,
		uses: uses.length,
	};
	if (referencePrice === null) return result;

	const avoidedCost = uses.length * referencePrice;
	const recouped = avoidedCost - runningCost;
	if (result.hasUnknownUpfrontCost) {
		return { ...result, avoidedCost, recouped };
	}

	const earnings = uses.map(({ product, time }) => ({
		earned: referencePrice - getRunningCost(product),
		time,
	}));

	let balance = -upfrontCost;
	const breakEven = earnings.find(({ earned }) => {
		balance += earned;
		return balance >= 0;
	});
	const remaining = upfrontCost - recouped;

	return {
		...result,
		avoidedCost,
		breakEvenDate:
			breakEven && upfrontCost > 0 && remaining <= 0
				? new Date(breakEven.time)
				: null,
		estimatedBreakEvenDate:
			remaining > 0 && earnings.length > 0
				? estimateBreakEven(earnings, remaining, now)
				: null,
		netSavings: recouped - upfrontCost,
		recouped,
	};
}
