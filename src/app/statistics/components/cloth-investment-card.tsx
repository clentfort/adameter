'use client';

import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { ClothInvestment } from '../utils/cloth-investment';
import { cn } from 'cn';
import { format as formatDate } from 'date-fns';
import { fbs } from 'fbtee';
import Link from 'next/link';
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
import ChildBreakdown, { groupByChild } from './child-breakdown';
import CostRow from './cost-row';

interface ClothInvestmentCardProps {
	changes: DiaperChange[];
	investment: ClothInvestment;
	products: DiaperProduct[];
	referencePrice: number | null;
}

/** Whether the household's cloth diapers have paid off, over all time. */
export default function ClothInvestmentCard({
	changes,
	investment,
	products,
	referencePrice,
}: ClothInvestmentCardProps) {
	const [currency] = useCurrency();
	const { locale } = useLanguage();
	const profiles = useProfilesSnapshot();
	const format = (value: number) => formatCurrency(value, currency, locale);

	const clothIds = new Set(
		products.filter((product) => product.isReusable).map(({ id }) => id),
	);
	const usesByChild = groupByChild(
		changes.filter((change) => clothIds.has(change.diaperProductId ?? '')),
		profiles,
	);

	return (
		<Card className="gap-4 py-4" data-testid="cloth-investment-card">
			<CardHeader className="px-4">
				<CardTitle className="text-base">
					<fbt desc="Title for the card that shows whether cloth diapers have paid off">
						Cloth diapers
					</fbt>
				</CardTitle>
				<CardDescription>
					{profiles.length > 1 ? (
						<fbt desc="Notes that a statistic covers all children and is not limited to the selected time range">
							All children together, since the beginning
						</fbt>
					) : (
						<fbt desc="Notes that a statistic is not limited to the selected time range">
							Since the beginning
						</fbt>
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4 px-4">
				<Payoff format={format} investment={investment} />
				<ChildBreakdown
					shares={usesByChild.map(({ items, profile }) => ({
						id: profile?.id ?? 'other',
						label: (
							<fbt desc="How often a child used cloth diapers">
								<fbt:plural
									count={items.length}
									many="uses"
									name="count"
									showCount="yes"
								>
									use
								</fbt:plural>
							</fbt>
						),
						profile,
						value: items.length,
					}))}
				/>
				<dl className="space-y-2 border-t pt-3">
					<CostRow
						label={
							<fbt desc="Label for how often cloth diapers were used in total">
								Uses
							</fbt>
						}
						value={investment.uses}
					/>
					{investment.avoidedCost !== null && (
						<CostRow
							label={
								<fbt desc="Label for the estimated cost of the disposable diapers that cloth diapers replaced">
									Disposables avoided
								</fbt>
							}
							value={format(investment.avoidedCost)}
						/>
					)}
					<CostRow
						label={<fbt desc="Label for usage cost">Usage Cost</fbt>}
						value={format(-investment.runningCost)}
					/>
					<CostRow
						label={<fbt desc="Label for upfront cost">Upfront Cost</fbt>}
						value={format(-investment.upfrontCost)}
					/>
					{investment.netSavings !== null && (
						<CostRow
							className="border-t pt-2 font-semibold"
							label={
								<fbt desc="Label for savings from cloth diapers after all of their costs">
									Balance
								</fbt>
							}
							value={format(investment.netSavings)}
						/>
					)}
				</dl>
				<div className="space-y-1 text-xs text-muted-foreground">
					{referencePrice !== null && (
						<p>
							<fbt desc="Explains how savings from cloth diapers are estimated">
								Estimate: each use replaces one disposable diaper at{' '}
								<fbt:param name="price">{format(referencePrice)}</fbt:param>,
								the average of all your purchases.
							</fbt>
						</p>
					)}
					{(investment.hasUnknownUpfrontCost ||
						investment.hasUnknownRunningCost) && (
						<p>
							<Link
								className="underline underline-offset-4"
								href="/settings/diapers"
							>
								<fbt desc="Hint that some cloth diapers have no upfront cost or cost per use set. Links to the diaper product settings">
									Some cloth diaper costs are missing. Add them in the settings.
								</fbt>
							</Link>
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

function Payoff({
	format,
	investment,
}: {
	format: (value: number) => string;
	investment: ClothInvestment;
}) {
	const { breakEvenDate, estimatedBreakEvenDate, netSavings, recouped } =
		investment;

	if (recouped === null) {
		return (
			<p className="text-sm">
				<Link className="underline underline-offset-4" href="/settings/diapers">
					<fbt desc="Asks to log a disposable diaper purchase, so savings from cloth diapers can be estimated. Links to the diaper product settings">
						Log a purchase of disposable diapers to see what cloth diapers save
						you.
					</fbt>
				</Link>
			</p>
		);
	}

	if (netSavings === null) {
		return (
			<div className="space-y-2">
				<p className="text-2xl font-bold tabular-nums">
					<fbt desc="Headline when a purchase price of the cloth diapers is unknown: what they saved before that price">
						<fbt:param name="amount">{format(recouped)}</fbt:param> earned back
					</fbt>
				</p>
				<p className="text-sm text-muted-foreground">
					<fbt desc="Shown when it cannot be calculated whether cloth diapers have paid off, because their upfront cost is not set">
						An upfront cost is missing, so there is no telling when they pay
						off.
					</fbt>
				</p>
			</div>
		);
	}

	const hasPaidOff = netSavings >= 0;
	const progress = hasPaidOff
		? 1
		: Math.max(0, recouped / investment.upfrontCost);

	return (
		<div className="space-y-2">
			<p
				className={cn(
					'text-2xl font-bold tabular-nums',
					hasPaidOff && 'text-green-700 dark:text-green-400',
				)}
			>
				{hasPaidOff ? (
					<fbt desc="Headline once cloth diapers have saved money overall">
						<fbt:param name="amount">{format(netSavings)}</fbt:param> saved
					</fbt>
				) : (
					<fbt desc="Headline while cloth diapers have not paid off yet: how much money is missing until they do">
						<fbt:param name="amount">{format(-netSavings)}</fbt:param> to go
					</fbt>
				)}
			</p>
			{investment.upfrontCost > 0 && (
				<div
					aria-label={fbs(
						'Share of the cloth diaper purchase earned back',
						'Accessible label for the progress bar of the cloth diaper investment',
					)}
					aria-valuemax={100}
					aria-valuemin={0}
					aria-valuenow={Math.floor(progress * 100)}
					className="h-2.5 overflow-hidden rounded-full bg-muted"
					role="progressbar"
				>
					<div
						className="h-full rounded-full bg-green-600 dark:bg-green-500"
						style={{ width: `${progress * 100}%` }}
					/>
				</div>
			)}
			{(!hasPaidOff || breakEvenDate) && (
				<p className="text-sm text-muted-foreground">
					{breakEvenDate ? (
						<fbt desc="When cloth diapers had earned back their purchase price">
							Paid off since{' '}
							<fbt:param name="date">
								{formatDate(breakEvenDate, 'PP')}
							</fbt:param>
						</fbt>
					) : estimatedBreakEvenDate ? (
						<fbt desc="Forecast of when cloth diapers will have earned back their purchase price, based on the last 30 days">
							At the current pace, paid off by{' '}
							<fbt:param name="date">
								{formatDate(estimatedBreakEvenDate, 'PP')}
							</fbt:param>
						</fbt>
					) : (
						<fbt desc="Shown when it cannot be estimated when cloth diapers will have earned back their purchase price">
							Not paid off yet
						</fbt>
					)}
				</p>
			)}
		</div>
	);
}
