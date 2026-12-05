import type { DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';

/**
 * Weighted average price per diaper for each product:
 * total price paid / total diapers bought.
 */
export function getPurchaseAverages(
	purchases: Pick<
		DiaperPurchase,
		'diaperCount' | 'diaperProductId' | 'totalPrice'
	>[],
): Map<string, number> {
	const totals = new Map<string, { count: number; price: number }>();

	for (const purchase of purchases) {
		const total = totals.get(purchase.diaperProductId) ?? {
			count: 0,
			price: 0,
		};
		total.count += purchase.diaperCount;
		total.price += purchase.totalPrice;
		totals.set(purchase.diaperProductId, total);
	}

	const averages = new Map<string, number>();
	for (const [productId, { count, price }] of totals) {
		if (count > 0) averages.set(productId, price / count);
	}

	return averages;
}

/**
 * Disposable products get their cost per diaper from purchases only.
 * Reusable products keep their manual cost per use.
 */
export function withPurchaseCostPerDiaper(
	products: DiaperProduct[],
	purchaseAverages: Map<string, number>,
): DiaperProduct[] {
	return products.map((product) =>
		product.isReusable
			? product
			: { ...product, costPerDiaper: purchaseAverages.get(product.id) },
	);
}
