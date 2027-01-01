import type { DiaperProduct } from '@/types/diaper';
import { subDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { createDiaperChange } from '@/test-utils/factories/diaper-change';
import { getClothInvestment } from './cloth-investment';

const NOW = new Date('2026-12-31T12:00:00.000Z');

const CLOTH: DiaperProduct = {
	costPerDiaper: 0.1,
	id: 'cloth',
	isReusable: true,
	name: 'Cloth',
	upfrontCost: 10,
};

/** `count` uses on consecutive days, the last one today. */
function uses(count: number, profileId?: string, diaperProductId = 'cloth') {
	return Array.from({ length: count }, (_, index) =>
		createDiaperChange({
			diaperProductId,
			profileId,
			timestamp: subDays(NOW, count - 1 - index).toISOString(),
		}),
	);
}

function calculate(
	overrides: Partial<Parameters<typeof getClothInvestment>[0]> = {},
) {
	return getClothInvestment({
		changes: uses(10),
		now: NOW,
		products: [CLOTH],
		referencePrice: 0.3,
		...overrides,
	})!;
}

describe('getClothInvestment', () => {
	it('counts the upfront cost once for the uses of all children', () => {
		const investment = calculate({
			changes: [...uses(30, 'mia'), ...uses(30, 'ben')],
		});

		expect(investment.uses).toBe(60);
		expect(investment.avoidedCost).toBeCloseTo(18);
		expect(investment.runningCost).toBeCloseTo(6);
		expect(investment.recouped).toBeCloseTo(12);
		expect(investment.netSavings).toBeCloseTo(2);
	});

	it('finds the use that earned back the upfront cost', () => {
		const investment = calculate({
			changes: uses(20),
			products: [{ ...CLOTH, upfrontCost: 1.9 }],
		});

		// The tenth of 20 daily uses at 0.20 each.
		expect(investment.breakEvenDate).toEqual(subDays(NOW, 10));
		expect(investment.estimatedBreakEvenDate).toBeNull();
	});

	it('forecasts with the pace of the last 30 days, not of all time', () => {
		const single = calculate({
			changes: uses(40),
			products: [{ ...CLOTH, upfrontCost: 9.9 }],
		});
		const withSibling = calculate({
			changes: [
				...uses(40, 'mia'),
				...uses(40, 'ben').filter(
					({ timestamp }) => Date.parse(timestamp) > subDays(NOW, 30).getTime(),
				),
			],
			products: [{ ...CLOTH, upfrontCost: 15.9 }],
		});

		// 1.90 left at 0.20 per day.
		expect(single.estimatedBreakEvenDate).toEqual(
			new Date('2027-01-10T12:00:00.000Z'),
		);
		// 1.90 left at 0.40 per day.
		expect(withSibling.estimatedBreakEvenDate).toEqual(
			new Date('2027-01-05T12:00:00.000Z'),
		);
	});

	it('does not forecast from a few days or without savings', () => {
		expect(calculate({ changes: uses(3) }).estimatedBreakEvenDate).toBeNull();
		expect(calculate({ referencePrice: 0.05 })).toMatchObject({
			breakEvenDate: null,
			estimatedBreakEvenDate: null,
		});
		expect(
			calculate({
				changes: uses(10).map((change) => ({
					...change,
					timestamp: subDays(new Date(change.timestamp), 60).toISOString(),
				})),
			}).estimatedBreakEvenDate,
		).toBeNull();
	});

	it('does not forecast from a margin that is only rounding noise', () => {
		const referencePrice = (3 + 5.4) / 40;
		expect(referencePrice).toBeGreaterThan(0.21);
		const investment = calculate({
			products: [{ ...CLOTH, costPerDiaper: 0.21 }],
			referencePrice,
		});
		expect(investment.estimatedBreakEvenDate).toBeNull();
	});

	it('counts a use once when the potty was hit as well', () => {
		const [change] = uses(1);
		const investment = calculate({
			changes: [
				{ ...change, containsUrine: false, pottyUrine: true },
				createDiaperChange({ containsUrine: false, pottyUrine: true }),
			],
		});
		expect(investment.uses).toBe(1);
		expect(investment.avoidedCost).toBeCloseTo(0.3);
	});

	it('knows no savings without the price of a disposable', () => {
		expect(calculate({ referencePrice: null })).toMatchObject({
			avoidedCost: null,
			netSavings: null,
			recouped: null,
			upfrontCost: 10,
			uses: 10,
		});
	});

	it('tells an unknown upfront cost from a free one', () => {
		const unknown = calculate({
			products: [{ ...CLOTH, upfrontCost: undefined }],
		});
		expect(unknown.recouped).toBeCloseTo(2);
		expect(unknown.netSavings).toBeNull();
		expect(unknown.hasUnknownUpfrontCost).toBe(true);

		const partlyUnknown = calculate({
			products: [
				{ ...CLOTH, upfrontCost: 1 },
				{ ...CLOTH, id: 'gift', upfrontCost: undefined },
			],
		});
		expect(partlyUnknown.netSavings).toBeNull();
		expect(partlyUnknown.breakEvenDate).toBeNull();

		const free = calculate({ products: [{ ...CLOTH, upfrontCost: 0 }] });
		expect(free.netSavings).toBeCloseTo(2);
		expect(free.breakEvenDate).toBeNull();
	});

	it('flags uses without a running cost and ignores unusable values', () => {
		const investment = calculate({
			changes: [
				...uses(1),
				createDiaperChange({
					diaperProductId: 'cloth',
					timestamp: 'not a date',
				}),
			],
			products: [{ ...CLOTH, costPerDiaper: Number.NaN }],
		});
		expect(investment).toMatchObject({
			hasUnknownRunningCost: true,
			runningCost: 0,
			uses: 1,
		});
	});

	it('returns null without cloth diapers', () => {
		expect(
			getClothInvestment({
				changes: uses(1),
				now: NOW,
				products: [{ ...CLOTH, isReusable: false }],
				referencePrice: 0.3,
			}),
		).toBeNull();
	});
});
