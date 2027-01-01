'use client';

import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { DiaperPurchase } from '@/types/diaper-purchase';
import type { StatisticsRange } from '../hooks/use-statistics-range-data';
import { useMemo } from 'react';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { formatCurrency } from '@/utils/format-currency';
import { getDiaperCosts, getPurchaseTotal } from '../utils/household-costs';
import ChildBreakdown, { groupByChild } from './child-breakdown';
import ComparisonValue from './comparison-value';
import CostRow from './cost-row';
import { StatHeadline } from './stats-card';

interface HouseholdCostsCardProps extends StatisticsRange {
	changes: DiaperChange[];
	now: Date;
	products: DiaperProduct[];
	purchases: DiaperPurchase[];
}

export default function HouseholdCostsCard({
	changes,
	now,
	primary,
	products,
	purchases,
	secondary,
}: HouseholdCostsCardProps) {
	const [currency] = useCurrency();
	const { locale } = useLanguage();
	const profiles = useProfilesSnapshot();
	const format = (value: number) => formatCurrency(value, currency, locale);

	const { byChild, costs, previousCosts } = useMemo(() => {
		const getCosts = (items: DiaperChange[], range: typeof primary) =>
			getDiaperCosts({ changes: items, now, products, range });
		return {
			byChild: groupByChild(changes, profiles)
				.map(({ items, profile }) => ({
					profile,
					total: getCosts(items, primary).total,
				}))
				.filter(({ total }) => total > 0),
			costs: getCosts(changes, primary),
			previousCosts: secondary && getCosts(changes, secondary),
		};
	}, [changes, now, primary, products, profiles, secondary]);
	const paid = useMemo(
		() => getPurchaseTotal(purchases, primary),
		[primary, purchases],
	);

	return (
		<Card className="gap-4 py-4" data-testid="household-costs-card">
			<CardHeader className="px-4">
				<CardTitle className="text-base">
					<fbt desc="Title for the card with the cost of all diapers used in the selected time range">
						Diapers used
					</fbt>
				</CardTitle>
				{profiles.length > 1 && (
					<CardDescription>
						<fbt desc="Notes that a statistic covers all children of the household">
							All children together
						</fbt>
					</CardDescription>
				)}
			</CardHeader>
			<CardContent className="space-y-4 px-4">
				<StatHeadline
					comparison={
						previousCosts && (
							<ComparisonValue
								current={costs.total}
								inverse
								previous={previousCosts.total}
							/>
						)
					}
					value={format(costs.total)}
				/>
				<ChildBreakdown
					shares={byChild.map(({ profile, total }) => ({
						id: profile?.id ?? 'other',
						label: format(total),
						profile,
						value: total,
					}))}
				/>
				<dl className="space-y-2 border-t pt-3">
					<CostRow
						label={
							<fbt desc="Label for average diaper cost per day">
								Avg per day
							</fbt>
						}
						value={format(costs.perDay)}
					/>
					<CostRow
						label={
							<fbt desc="Label for the money spent on disposable diapers in the selected time range">
								Disposables bought
							</fbt>
						}
						value={format(paid)}
					/>
				</dl>
				{costs.unpricedChanges > 0 && (
					<p className="text-xs text-muted-foreground">
						<fbt desc="Hint that some diaper changes are missing from the cost statistics">
							<fbt:plural
								count={costs.unpricedChanges}
								many="diaper changes are"
								name="count"
								showCount="yes"
							>
								diaper change is
							</fbt:plural>{' '}
							not included because the product or its price is missing.
						</fbt>
					</p>
				)}
			</CardContent>
		</Card>
	);
}
