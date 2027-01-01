import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { ExcludedDays } from './excluded-days';
import { addDays } from 'date-fns';
import { getDaySpan } from './day-span';
import {
	getDisposableAverages,
	getDisposableChanges,
	getDisposableCostPerDiaper,
	isSavedByPotty,
} from './diaper-savings';

export interface ReusableSavingsMetrics {
	breakEvenDate: Date | null;
	estimatedBreakEvenDate: Date | null;
	hypotheticalDisposableCost: number;
	pottySavings: number;
	reusableSavings: number;
	totalCost: number;
	totalSavings: number;
	upfrontCostTotal: number;
	usageCost: number;
}

export interface ReusableChange {
	reusableCost: number;
	timestamp: Date;
}

export interface SavingsEvent {
	contribution: number;
	timestamp: Date;
}

export function getUpfrontCostTotal(reusableProducts: DiaperProduct[]): number {
	return reusableProducts.reduce((sum, product) => {
		if (
			typeof product.upfrontCost !== 'number' ||
			!Number.isFinite(product.upfrontCost)
		) {
			return sum;
		}

		return sum + product.upfrontCost;
	}, 0);
}

export function getReusableChanges(
	allDiaperChanges: DiaperChange[],
	productById: Map<string, DiaperProduct>,
): ReusableChange[] {
	return allDiaperChanges
		.map((change) => {
			const productId = change.diaperProductId;
			if (!productId) return null;

			const product = productById.get(productId);
			if (!product || !product.isReusable) return null;

			return {
				reusableCost:
					typeof product.costPerDiaper === 'number' &&
					Number.isFinite(product.costPerDiaper)
						? product.costPerDiaper
						: 0,
				timestamp: new Date(change.timestamp),
			};
		})
		.filter((item): item is ReusableChange => item !== null);
}

export function findBreakEvenDate(
	sortedSavingsEvents: SavingsEvent[],
	upfrontCostTotal: number,
): Date | null {
	if (sortedSavingsEvents.length === 0) {
		return null;
	}

	let runningSavings = -upfrontCostTotal;
	for (const event of sortedSavingsEvents) {
		runningSavings += event.contribution;
		if (runningSavings >= 0) {
			return event.timestamp;
		}
	}

	return null;
}

export function estimateBreakEvenDate(
	sortedSavingsEvents: SavingsEvent[],
	totalSavings: number,
	excludedDays?: ExcludedDays,
): Date | null {
	if (totalSavings >= 0 || sortedSavingsEvents.length === 0) {
		return null;
	}

	const firstEventDate = sortedSavingsEvents[0].timestamp;
	const latestEventDate = sortedSavingsEvents.at(-1)!.timestamp;
	const elapsedDays = getDaySpan(
		[firstEventDate, latestEventDate],
		excludedDays,
	);
	const positiveContributionTotal = sortedSavingsEvents.reduce(
		(sum, event) => sum + event.contribution,
		0,
	);
	const contributionPerDay = positiveContributionTotal / elapsedDays;

	if (contributionPerDay > 0) {
		return addDays(
			latestEventDate,
			Math.ceil(Math.abs(totalSavings) / contributionPerDay),
		);
	}

	return null;
}

export function getHypotheticalDisposableCost(
	allDiaperChanges: DiaperChange[],
	productById: Map<string, DiaperProduct>,
	averages = getDisposableAverages(
		allDiaperChanges,
		getDisposableChanges(allDiaperChanges, productById),
	),
): number {
	return allDiaperChanges.reduce((sum, change) => {
		const average = averages.get(Date.parse(change.timestamp));
		const product = change.diaperProductId
			? productById.get(change.diaperProductId)
			: undefined;
		return sum + (average ?? getDisposableCostPerDiaper(product) ?? 0);
	}, 0);
}

export function calculateReusableSavingsMetrics(
	allDiaperChanges: DiaperChange[],
	productById: Map<string, DiaperProduct>,
	excludedDays?: ExcludedDays,
): ReusableSavingsMetrics | null {
	const reusableProducts = [...productById.values()].filter(
		(product) => product.isReusable,
	);
	if (reusableProducts.length === 0) {
		return null;
	}

	const upfrontCostTotal = getUpfrontCostTotal(reusableProducts);
	const averages = getDisposableAverages(
		allDiaperChanges,
		getDisposableChanges(allDiaperChanges, productById),
	);
	const reusableChanges = getReusableChanges(allDiaperChanges, productById);

	const pottyEvents = allDiaperChanges
		.filter(isSavedByPotty)
		.map((change) => ({ timestamp: new Date(change.timestamp) }));

	let reusableSavingsWithoutUpfront = 0;
	const savingsEvents: SavingsEvent[] = [];

	for (const reusableChange of reusableChanges) {
		const averageDisposable = averages.get(reusableChange.timestamp.getTime());
		if (averageDisposable === undefined) continue;

		const contribution = averageDisposable - reusableChange.reusableCost;
		reusableSavingsWithoutUpfront += contribution;
		savingsEvents.push({ contribution, timestamp: reusableChange.timestamp });
	}

	let pottySavings = 0;
	for (const pottyEvent of pottyEvents) {
		const averageDisposable = averages.get(pottyEvent.timestamp.getTime());
		if (averageDisposable === undefined) continue;

		pottySavings += averageDisposable;
		savingsEvents.push({
			contribution: averageDisposable,
			timestamp: pottyEvent.timestamp,
		});
	}

	const reusableSavings = reusableSavingsWithoutUpfront - upfrontCostTotal;
	const totalSavings = reusableSavings + pottySavings;

	const sortedSavingsEvents = [...savingsEvents].sort(
		(a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
	);

	const breakEvenDate = findBreakEvenDate(
		sortedSavingsEvents,
		upfrontCostTotal,
	);

	const estimatedBreakEvenDate = breakEvenDate
		? null
		: estimateBreakEvenDate(sortedSavingsEvents, totalSavings, excludedDays);

	const usageCost = reusableChanges.reduce(
		(sum, change) => sum + change.reusableCost,
		0,
	);

	const hypotheticalDisposableCost = getHypotheticalDisposableCost(
		allDiaperChanges,
		productById,
		averages,
	);

	return {
		breakEvenDate,
		estimatedBreakEvenDate,
		hypotheticalDisposableCost,
		pottySavings,
		reusableSavings,
		totalCost: usageCost + upfrontCostTotal,
		totalSavings,
		upfrontCostTotal,
		usageCost,
	};
}
