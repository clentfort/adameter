import type { DiaperProduct } from '@/types/diaper';
import { describe, expect, it } from 'vitest';
import {
	getPurchaseAverages,
	withPurchaseCostPerDiaper,
} from './diaper-purchase-averages';

describe('getPurchaseAverages', () => {
	it('weights the average by the number of diapers bought', () => {
		const averages = getPurchaseAverages([
			{ diaperCount: 100, diaperProductId: 'a', totalPrice: 20 },
			{ diaperCount: 50, diaperProductId: 'a', totalPrice: 25 },
			{ diaperCount: 10, diaperProductId: 'b', totalPrice: 5 },
		]);

		expect(averages.get('a')).toBeCloseTo(45 / 150);
		expect(averages.get('b')).toBe(0.5);
	});

	it('has no average for products without purchases', () => {
		expect(getPurchaseAverages([]).get('a')).toBeUndefined();
	});
});

describe('withPurchaseCostPerDiaper', () => {
	const disposable: DiaperProduct = {
		costPerDiaper: 0.99,
		id: 'disposable',
		isReusable: false,
		name: 'Disposable',
	};
	const reusable: DiaperProduct = {
		costPerDiaper: 0.05,
		id: 'reusable',
		isReusable: true,
		name: 'Reusable',
	};

	it('uses the purchase average for disposables and ignores the stored cost', () => {
		const [pricedDisposable, pricedReusable] = withPurchaseCostPerDiaper(
			[disposable, reusable],
			new Map([
				['disposable', 0.3],
				['reusable', 9],
			]),
		);

		expect(pricedDisposable.costPerDiaper).toBe(0.3);
		expect(pricedReusable.costPerDiaper).toBe(0.05);
	});

	it('leaves disposables without purchases without a cost', () => {
		const [pricedDisposable] = withPurchaseCostPerDiaper(
			[disposable],
			new Map(),
		);

		expect(pricedDisposable.costPerDiaper).toBeUndefined();
	});
});
