'use client';

import type { DiaperChange } from '@/types/diaper';
import type { StatisticsRange } from '../hooks/use-statistics-range-data';
import { useMemo, useState } from 'react';
import { useHouseholdDiaperChangesSnapshot } from '@/hooks/use-diaper-changes';
import { useDiaperProductsSnapshot } from '@/hooks/use-diaper-products';
import { useDiaperPurchasesSnapshot } from '@/hooks/use-diaper-purchases';
import {
	getPurchaseAverages,
	withPurchaseCostPerDiaper,
} from '@/utils/diaper-purchase-averages';
import { useStatisticsRangeData } from '../hooks/use-statistics-range-data';
import { getClothInvestment } from '../utils/cloth-investment';
import { getDisposableReferencePrice } from '../utils/household-costs';
import ClothInvestmentCard from './cloth-investment-card';
import DiaperProductBreakdown from './diaper-product-breakdown';
import HouseholdCostsCard from './household-costs-card';
import NoDataMessage from './no-data-message';
import PottySavingsStats from './potty-savings-stats';

/** Costs of the whole household: products are bought for all children. */
export default function CostsTab({ primary, secondary }: StatisticsRange) {
	const changes = useHouseholdDiaperChangesSnapshot();
	const storedProducts = useDiaperProductsSnapshot();
	const purchases = useDiaperPurchasesSnapshot();
	const [now] = useState(() => new Date());

	const products = useMemo(
		() =>
			withPurchaseCostPerDiaper(storedProducts, getPurchaseAverages(purchases)),
		[storedProducts, purchases],
	);
	const referencePrice = useMemo(
		() => getDisposableReferencePrice(purchases, storedProducts),
		[purchases, storedProducts],
	);
	const investment = useMemo(
		() => getClothInvestment({ changes, now, products, referencePrice }),
		[changes, now, products, referencePrice],
	);
	const { comparison, current } = useStatisticsRangeData({
		getTimestamp,
		items: changes,
		primary,
		secondary,
	});

	// A cloth diaper already counts as a replaced disposable. Counting a potty
	// hit of the same change as well would save two diapers at once.
	const isCloth = (change: DiaperChange) =>
		products.some(
			({ id, isReusable }) => isReusable && id === change.diaperProductId,
		);

	if (changes.length === 0 && purchases.length === 0 && !investment) {
		return (
			<NoDataMessage>
				<fbt desc="Message shown when there are no diaper changes or purchases to calculate costs from">
					No costs yet. Log diaper changes and purchases to see them here.
				</fbt>
			</NoDataMessage>
		);
	}

	return (
		<div className="space-y-4">
			<HouseholdCostsCard
				changes={changes}
				now={now}
				primary={primary}
				products={products}
				purchases={purchases}
				secondary={secondary}
			/>
			{investment && (
				<ClothInvestmentCard
					changes={changes}
					investment={investment}
					products={products}
					referencePrice={referencePrice}
				/>
			)}
			{current.length > 0 && (
				<DiaperProductBreakdown
					changes={changes}
					currentChanges={current}
					primary={primary}
					products={products}
					secondary={secondary}
				/>
			)}
			{referencePrice !== null && (
				<PottySavingsStats
					comparisonDiaperChanges={comparison?.filter(
						(change) => !isCloth(change),
					)}
					diaperChanges={current.filter((change) => !isCloth(change))}
					referencePrice={referencePrice}
				/>
			)}
		</div>
	);
}

function getTimestamp(change: { timestamp: string }) {
	return change.timestamp;
}
