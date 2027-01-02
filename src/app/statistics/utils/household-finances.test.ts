import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import { describe, expect, it } from 'vitest';
import { getRangeDates } from '@/utils/get-range-dates';
import {
	createHouseholdFinanceModel,
	getAllTimeClothFinances,
	getPeriodFinances,
} from './household-finances';

const now = new Date('2025-03-20T12:00:00Z');
const { primary } = getRangeDates('7', undefined, now);

function product(
	id: string,
	fields: Partial<DiaperProduct> = {},
): DiaperProduct {
	return {
		id,
		isReusable: false,
		name: 'Same product name',
		profileId: 'robin',
		...fields,
	};
}

function change(
	id: string,
	diaperProductId: string | undefined,
	fields: Partial<DiaperChange> = {},
): DiaperChange {
	return {
		containsStool: false,
		containsUrine: true,
		diaperProductId,
		id,
		profileId: 'robin',
		timestamp: '2025-03-19T12:00:00Z',
		...fields,
	};
}

function purchase(
	id: string,
	diaperProductId: string,
	fields: Partial<DiaperPurchase> = {},
): DiaperPurchase {
	return {
		diaperCount: 20,
		diaperProductId,
		id,
		profileId: 'robin',
		purchaseDate: '2025-03-19',
		totalPrice: 10,
		...fields,
	};
}

describe('household finances', () => {
	it('estimates usage by referenced ID across siblings, but reports actual cash only in the selected period', () => {
		const paid = purchase('cash', 'archived');
		const modeled = purchase('modeled', 'free', {
			diaperCount: 60,
			isEstimated: true,
			profileId: 'alex',
			totalPrice: 0,
		});
		const paidEarlier = purchase('earlier', 'archived', {
			purchaseDate: '2025-01-30',
		});
		const model = createHouseholdFinanceModel({
			changes: [
				change('log-1', 'archived'),
				change('log-1', 'archived'),
				change('log-2', 'free', { profileId: 'alex' }),
				change('log-3', 'unknown', { profileId: 'alex' }),
				change('log-4', 'deleted', { profileId: 'alex' }),
				change('log-5', 'archived', { timestamp: '2025-01-30T12:00:00Z' }),
				change('potty-only', undefined, {
					containsUrine: false,
					pottyUrine: true,
				}),
			],
			products: [
				product('archived', { archived: true }),
				product('free', { profileId: 'alex' }),
				product('unknown', { profileId: 'alex' }),
			],
			purchases: [
				paid,
				paid,
				modeled,
				paidEarlier,
				purchase('paid-free', 'free', { diaperCount: 5, totalPrice: 0 }),
			],
		});
		const period = getPeriodFinances(model, primary);
		expect(period.estimate).toEqual({ priced: 2, total: 0.5, unpriced: 2 });
		expect(period.byOwner.get('alex')).toEqual({
			priced: 1,
			total: 0,
			unpriced: 2,
		});
		expect(period.actualCount).toBe(2);
		expect(period.actualTotal).toBe(10);
		// Weighted by diaper count; the imported estimate supplies a comparison price, not cash.
		expect(model.referencePrice).toBeCloseTo(20 / 105);
	});

	it('counts cloth stashes once per ID, not per use or name, and looks across all time', () => {
		const stash = product('stash', {
			archived: true,
			costPerDiaper: 0,
			isReusable: true,
			upfrontCost: 1,
		});
		const model = createHouseholdFinanceModel({
			changes: [
				change('a', 'stash', { timestamp: '2025-01-31T12:00:00Z' }),
				change('b', 'stash', { profileId: 'alex' }),
				change('c', 'stash-2', { profileId: 'alex' }),
			],
			products: [
				stash,
				stash,
				product('stash-2', {
					costPerDiaper: 0.25,
					isReusable: true,
					profileId: 'alex',
					upfrontCost: 2,
				}),
				product('reference'),
			],
			purchases: [purchase('ref', 'reference', { diaperCount: 5 })],
		});
		expect(getPeriodFinances(model, primary).estimate).toEqual({
			priced: 2,
			total: 0.25,
			unpriced: 0,
		});
		expect(getAllTimeClothFinances(model, now)).toMatchObject({
			avoided: 6,
			balance: 2.75,
			breakEven: new Date('2025-03-19T12:00:00Z'),
			stashes: 2,
			upfrontTotal: 3,
			uses: 3,
		});
	});

	it('withholds payoff when costs or the reference are unknown, not when they are zero', () => {
		const changes = [change('log', 'stash')];
		const reference = product('reference');
		const free = purchase('free', 'reference', { totalPrice: 0 });
		const calculate = (
			fields: Partial<DiaperProduct>,
			purchases: DiaperPurchase[] = [free],
		) =>
			getAllTimeClothFinances(
				createHouseholdFinanceModel({
					changes,
					products: [
						reference,
						product('stash', { isReusable: true, ...fields }),
					],
					purchases,
				}),
				now,
			);
		expect(calculate({ costPerDiaper: 0, upfrontCost: 0 })).toMatchObject({
			avoided: 0,
			balance: 0,
		});
		expect(calculate({ costPerDiaper: 0, upfrontCost: 0 }, [])).toMatchObject({
			avoided: null,
			balance: null,
		});
		expect(calculate({ upfrontCost: 0 })).toMatchObject({
			avoided: 0,
			balance: null,
			usage: { unpriced: 1 },
		});
		expect(calculate({ costPerDiaper: 0 })).toMatchObject({
			avoided: 0,
			balance: null,
			unpricedStashes: 1,
		});
	});
});
