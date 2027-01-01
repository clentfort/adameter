import type { ReactNode } from 'react';
import { endOfDay } from 'date-fns';
import Link from 'next/link';
import { useMemo } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { formatCurrency } from '@/utils/format-currency';
import { useHouseholdFinances } from '../hooks/use-household-finances';
import {
	getAllTimeClothFinances,
	getPeriodFinances,
} from '../utils/household-finances';
import PeriodPicker, { usePreviewPeriod } from './period-picker';

export default function HouseholdCosts() {
	const { locale } = useLanguage();
	const [currency] = useCurrency();
	const profiles = useProfilesSnapshot();
	const period = usePreviewPeriod('all');
	const { range } = period;
	const model = useHouseholdFinances();
	const current = useMemo(
		() => range && getPeriodFinances(model, range.primary),
		[model, range],
	);
	const cloth = useMemo(
		() => getAllTimeClothFinances(model, endOfDay(period.dayStart)),
		[model, period.dayStart],
	);
	const money = (value: number) => formatCurrency(value, currency, locale);
	const dates = new Intl.DateTimeFormat(locale.replace('_', '-'), {
		dateStyle: 'medium',
	});
	const numbers = new Intl.NumberFormat(locale.replace('_', '-'));
	const owners =
		current &&
		[...current.byOwner].map(([id, estimate]) => ({
			estimate,
			id,
			name: profiles.find((profile) => profile.id === id)?.name,
		}));

	return (
		<>
			<header className="mt-2">
				<h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
					<fbt desc="Title for diaper spending across all child profiles">
						Household diaper costs
					</fbt>
				</h1>
				<p className="mt-1 text-sm text-muted-foreground">
					<fbt desc="Notes that the diaper finances cover all child profiles regardless of the one selected">
						All children together, including archived diaper products.
					</fbt>
				</p>
			</header>
			<PeriodPicker {...period} />
			{current && (
				<>
					<section
						aria-labelledby="usage-cost-heading"
						className="space-y-2 border-t py-4"
					>
						<h2 className="text-lg font-semibold" id="usage-cost-heading">
							<fbt desc="Heading for the estimated cost of diapers used during a selected period, not cash paid">
								Estimated cost of diapers used
							</fbt>
						</h2>
						{current.estimate.priced > 0 ? (
							<p className="text-3xl font-bold tracking-tight tabular-nums">
								{money(current.estimate.total)}
							</p>
						) : (
							<p>
								<fbt desc="No diaper used in the selected date period had a known cost">
									No priced uses in this period.
								</fbt>
							</p>
						)}
						<details className="text-sm text-muted-foreground">
							<summary className="min-h-11 cursor-pointer content-center">
								<fbt desc="Disclosure label for the explanation of estimated diaper usage costs">
									How this is estimated
								</fbt>
							</summary>
							<p>
								<fbt desc="Explains how usage costs are estimated and distinguishes them from purchase payments">
									Uses each disposable product’s average purchase price per
									diaper and each cloth product’s cost per use. This is not a
									payment total.
								</fbt>
							</p>
						</details>
						{current.estimate.unpriced > 0 && (
							<p className="text-sm text-muted-foreground">
								<fbt desc="Count of diaper logs excluded from the use estimate due to an unknown product or cost">
									Logs left out because the product or its price is unknown:{' '}
									<fbt:param name="count">
										{numbers.format(current.estimate.unpriced)}
									</fbt:param>.
								</fbt>
							</p>
						)}
						{owners && owners.length > 1 && (
							<dl className="divide-y border-t">
								{owners.map(({ estimate, id, name }) => (
									<CostRow
										key={id ?? ''}
										label={
											name || (
												<fbt desc="Name shown in cost breakdown if records have no named child profile">
													Unnamed profile
												</fbt>
											)
										}
										value={
											estimate.priced ? (
												money(estimate.total)
											) : (
												<fbt desc="Cost breakdown value with no known price">
													Not priced
												</fbt>
											)
										}
									/>
								))}
							</dl>
						)}
					</section>
					<section
						aria-labelledby="actual-cost-heading"
						className="space-y-2 border-t py-4"
					>
						<h2 className="text-lg font-semibold" id="actual-cost-heading">
							<fbt desc="Heading for recorded cash spending on disposable diaper purchases during selected dates">
								Recorded disposable purchases
							</fbt>
						</h2>
						{current.actualCount ? (
							<p className="text-3xl font-bold tracking-tight tabular-nums">
								{money(current.actualTotal)}
							</p>
						) : (
							<p>
								<fbt desc="Empty state when no actual disposable diaper purchases were logged for the selected dates">
									No purchases logged in this period.
								</fbt>
							</p>
						)}
						<p className="text-sm text-muted-foreground">
							<fbt desc="Explains the period purchase total excludes prices that were estimated or not entered">
								Money recorded as paid in this period. Estimated prices are not
								included.
							</fbt>
						</p>
					</section>
				</>
			)}
			<section
				aria-labelledby="cloth-cost-heading"
				className="space-y-2 border-y py-4"
			>
				<h2 className="text-lg font-semibold" id="cloth-cost-heading">
					<fbt desc="Heading for lifetime cloth diaper break-even calculations">
						Cloth payback over all time
					</fbt>
				</h2>
				<p className="text-sm text-muted-foreground">
					<fbt desc="Explains that the selected dates do not apply to the cloth payback section">
						The date selection above does not change this estimate.
					</fbt>
				</p>
				{cloth ? (
					<ClothPayback
						cloth={cloth}
						date={(value) => dates.format(value)}
						money={money}
						number={(value) => numbers.format(value)}
						referencePrice={model.referencePrice}
					/>
				) : (
					<p>
						<fbt desc="Empty state when no cloth diaper products have been saved">
							No cloth products recorded.
						</fbt>
					</p>
				)}
			</section>
			<p className="mt-4 text-sm text-muted-foreground">
				<fbt desc="Explains that duplicate product names are not merged for household calculations">
					Each product record is separate, even when two have the same name.
					Each cloth stash’s upfront cost is counted once per record.
				</fbt>
			</p>
			<Link
				className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
				href="/settings/diapers"
				prefetch={false}
			>
				<fbt desc="Link to settings where diaper product costs and purchases are managed">
					Manage diaper products and purchases
				</fbt>
			</Link>
		</>
	);
}

function CostRow({ label, value }: { label: ReactNode; value: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-4 py-2 text-sm">
			<dt>{label}</dt>
			<dd className="shrink-0 font-medium tabular-nums">{value}</dd>
		</div>
	);
}

function ClothPayback({
	cloth,
	date,
	money,
	number,
	referencePrice,
}: {
	cloth: NonNullable<ReturnType<typeof getAllTimeClothFinances>>;
	date: (value: Date) => string;
	money: (value: number) => string;
	number: (value: number) => string;
	referencePrice: number | null;
}) {
	return (
		<>
			<p className="pt-1 text-xl font-bold tabular-nums">
				{cloth.balance === null ? (
					<fbt desc="Cloth payback cannot be calculated without the comparison price and the relevant cloth costs">
						Payback not known yet
					</fbt>
				) : cloth.balance < 0 ? (
					<fbt desc="Estimated remaining cost before cloth diapers pay for themselves">
						<fbt:param name="amount">{money(-cloth.balance)}</fbt:param> to
						break even
					</fbt>
				) : cloth.balance === 0 ? (
					<fbt desc="Cloth products have broken even exactly in the estimate">
						Estimated to break even
					</fbt>
				) : (
					<fbt desc="Estimated net savings once cloth diapers have paid for themselves">
						<fbt:param name="amount">{money(cloth.balance)}</fbt:param> saved
						after costs
					</fbt>
				)}
			</p>
			{cloth.breakEven ? (
				<p className="text-sm">
					<fbt desc="Historical date when cloth reached its estimated break-even point">
						Estimated break-even date:{' '}
						<fbt:param name="date">{date(cloth.breakEven)}</fbt:param>
					</fbt>
				</p>
			) : (
				cloth.projection && (
					<p className="text-sm">
						<fbt desc="Projected cloth break-even date if recent usage continues">
							At the pace of the last 30 days:{' '}
							<fbt:param name="date">{date(cloth.projection)}</fbt:param>
						</fbt>
					</p>
				)
			)}
			<dl className="divide-y border-t">
				<CostRow
					label={
						<fbt desc="Count label for cloth diaper uses over all time">
							Logged cloth uses
						</fbt>
					}
					value={number(cloth.uses)}
				/>
				{cloth.avoided !== null && (
					<CostRow
						label={
							<fbt desc="Estimated amount that disposable diapers would have cost instead of cloth">
								Estimated disposable cost avoided
							</fbt>
						}
						value={money(cloth.avoided)}
					/>
				)}
				{(cloth.usage.priced > 0 || !cloth.uses) && (
					<CostRow
						label={
							<fbt desc="Sum of known cloth running costs, excluding unpriced uses">
								Known cloth usage cost
							</fbt>
						}
						value={money(cloth.usage.total)}
					/>
				)}
				{cloth.unpricedStashes < cloth.stashes && (
					<CostRow
						label={
							<fbt desc="Sum of known upfront amounts for cloth stashes">
								Known cloth upfront cost
							</fbt>
						}
						value={money(cloth.upfrontTotal)}
					/>
				)}
			</dl>
			<p className="text-sm text-muted-foreground">
				{referencePrice === null ? (
					<fbt desc="Explains how to make the cloth comparison when there are no priced disposable purchase records">
						Log a priced disposable purchase to estimate what cloth replaced.
					</fbt>
				) : (
					<fbt desc="Explains the per-use cloth estimate based on all purchase records, weighted by number of disposable diapers">
						Each cloth use is compared with one disposable at{' '}
						<fbt:param name="price">{money(referencePrice)}</fbt:param> per
						diaper: the household average weighted by diapers bought, including
						estimated purchases.
					</fbt>
				)}
			</p>
			{(cloth.unpricedStashes > 0 || cloth.usage.unpriced > 0) && (
				<p className="text-sm text-muted-foreground">
					<fbt desc="Missing costs do not count as zero in the cloth payback calculation">
						Payback needs the missing cloth upfront or per-use costs. Enter zero
						only if there was no cost.
					</fbt>
				</p>
			)}
		</>
	);
}
