import type { ReactNode } from 'react';
import type { DateRange } from '@/utils/get-range-dates';
import type { createHouseholdFinanceModel } from '../utils/household-finances';
import { cn } from 'cn';
import { endOfDay } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import care from '@/components/care/care.module.css';
import { childColor } from '@/components/care/child-color';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { formatCurrency } from '@/utils/format-currency';
import StatsCard from '../components/stats-card';
import {
	getAllTimeClothFinances,
	getPeriodFinances,
} from '../utils/household-finances';
import styles from './statistics.module.css';

type FinanceModel = ReturnType<typeof createHouseholdFinanceModel>;
type Estimate = { priced: number; total: number; unpriced: number };

const uses = (estimate: Estimate) => estimate.priced + estimate.unpriced;

/** What diapers cost the household. The children share one inventory. */
export default function HouseholdCosts({
	dayStart,
	model,
	range,
}: {
	dayStart: number;
	model: FinanceModel;
	range: DateRange | undefined;
}) {
	const { locale } = useLanguage();
	const [currency] = useCurrency();
	const profiles = useProfilesSnapshot();
	const current = useMemo(
		() => range && getPeriodFinances(model, range),
		[model, range],
	);
	const cloth = useMemo(
		() => getAllTimeClothFinances(model, endOfDay(dayStart)),
		[dayStart, model],
	);
	const tag = locale.replace('_', '-');
	const numbers = new Intl.NumberFormat(tag);
	const money = (value: number) => formatCurrency(value, currency, locale);
	const cost = (estimate: Estimate) =>
		estimate.priced ? (
			money(estimate.total)
		) : (
			<span className="font-normal text-muted-foreground">
				<fbt desc="Cost breakdown value with no known price">Not priced</fbt>
			</span>
		);

	const byUse = <K,>([, a]: [K, Estimate], [, b]: [K, Estimate]) =>
		uses(b) - uses(a);
	const products = current ? [...current.byProduct].sort(byUse) : [];
	const children = current ? [...current.byOwner].sort(byUse) : [];
	const mostUses = products.length > 0 ? uses(products[0][1]) : 0;

	return (
		<>
			{current && (
				<div className={styles.tiles}>
					<StatsCard
						title={
							<fbt desc="Title of the amount paid for diapers in the chosen period">
								Paid
							</fbt>
						}
					>
						<Figure value={money(current.actualTotal)}>
							<fbt desc="Number of diaper purchases in the chosen period">
								<fbt:plural
									count={current.actualCount}
									many="purchases"
									showCount="yes"
								>
									purchase
								</fbt:plural>
							</fbt>
						</Figure>
					</StatsCard>
					<StatsCard
						title={
							<fbt desc="Title of the estimated value of the diapers used in the chosen period">
								Used (estimated)
							</fbt>
						}
					>
						<Figure value={cost(current.estimate)}>
							<fbt desc="Number of diapers used in the chosen period">
								<fbt:plural
									count={uses(current.estimate)}
									many="diapers"
									showCount="yes"
								>
									diaper
								</fbt:plural>
							</fbt>
						</Figure>
					</StatsCard>
				</div>
			)}
			{children.length > 1 && (
				<dl className={cn(styles.surface, 'px-4 py-1')}>
					{children.map(([id, estimate]) => {
						const profile = profiles.find((child) => child.id === id);
						return (
							<div
								className="flex min-h-11 items-center gap-3 py-1.5"
								key={id ?? ''}
							>
								<dt className="flex min-w-0 flex-1 items-center gap-3">
									<span
										aria-hidden="true"
										className={cn(
											care.childDot,
											'size-3.5 shrink-0 rounded-full',
										)}
										style={childColor(profile?.color)}
									/>
									<span className="wrap-anywhere">
										{profile?.name || (
											<fbt desc="Name shown in cost breakdown if records have no named child profile">
												Unnamed profile
											</fbt>
										)}
									</span>
								</dt>
								<dd className="font-semibold tabular-nums">{cost(estimate)}</dd>
							</div>
						);
					})}
				</dl>
			)}
			{products.length > 0 && (
				<dl className={cn(styles.surface, 'space-y-4 p-4')}>
					{products.map(([id, estimate]) => {
						const product = id ? model.products.get(id) : undefined;
						return (
							<div key={id ?? ''}>
								<div className="flex items-baseline justify-between gap-4">
									<dt className="min-w-0 font-medium wrap-anywhere">
										{product?.name ?? (
											<fbt desc="Cost breakdown row for diapers logged without a product">
												No product chosen
											</fbt>
										)}
									</dt>
									<dd className="shrink-0 font-semibold tabular-nums">
										{cost(estimate)}
									</dd>
								</div>
								<div className="mt-1.5 flex items-center gap-3">
									<div aria-hidden="true" className={cn(styles.bar, 'flex-1')}>
										<span
											style={
												{
													'--fill': product?.color,
													'width': `${(uses(estimate) / mostUses) * 100}%`,
												} as React.CSSProperties
											}
										/>
									</div>
									<span className="text-sm text-muted-foreground tabular-nums">
										{numbers.format(uses(estimate))} ×
									</span>
								</div>
							</div>
						);
					})}
				</dl>
			)}
			{cloth && (
				<Cloth
					cloth={cloth}
					money={money}
					month={(date) =>
						new Intl.DateTimeFormat(tag, {
							month: 'long',
							year: 'numeric',
						}).format(date)
					}
					number={(value) => numbers.format(value)}
				/>
			)}
			<details className={cn(styles.surface, 'group px-4')}>
				<summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
					<fbt desc="Disclosure label for the explanation of estimated diaper usage costs">
						How this is estimated
					</fbt>
					<ChevronRight
						aria-hidden="true"
						className="size-5 text-muted-foreground transition-transform group-open:rotate-90"
					/>
				</summary>
				<div className="space-y-2 pb-4 text-sm text-muted-foreground">
					<p>
						<fbt desc="Explains how the cost of used diapers is estimated">
							A disposable costs the average of what you paid for that product.
							A cloth diaper costs what you entered per use. Prices that are
							missing are left out, not counted as zero.
						</fbt>
					</p>
					{cloth && model.referencePrice !== null && (
						<p>
							<fbt desc="Explains what a cloth diaper use is compared with">
								Each cloth use replaces one disposable at{' '}
								<fbt:param name="price">
									{money(model.referencePrice)}
								</fbt:param>,
								your average across all purchases.
							</fbt>
						</p>
					)}
				</div>
			</details>
			<Link
				className={cn(
					styles.surface,
					'flex min-h-12 items-center justify-between gap-2 px-4 font-medium',
				)}
				href="/settings/diapers"
				prefetch={false}
			>
				<fbt desc="Link to settings where diaper product costs and purchases are managed">
					Manage diaper products and purchases
				</fbt>
				<ChevronRight
					aria-hidden="true"
					className="size-5 text-muted-foreground"
				/>
			</Link>
		</>
	);
}

function Figure({
	children,
	value,
}: {
	children: ReactNode;
	value: ReactNode;
}) {
	return (
		<>
			<div className="text-2xl font-bold tabular-nums">{value}</div>
			<div className="text-sm text-muted-foreground">{children}</div>
		</>
	);
}

/** Lifetime of the household's cloth diapers, whoever wears them. */
function Cloth({
	cloth,
	money,
	month,
	number,
}: {
	cloth: NonNullable<ReturnType<typeof getAllTimeClothFinances>>;
	money: (value: number) => string;
	month: (date: Date) => string;
	number: (value: number) => string;
}) {
	const { balance, upfrontTotal } = cloth;
	const earned =
		balance === null || upfrontTotal <= 0
			? null
			: Math.min(1, Math.max(0, (balance + upfrontTotal) / upfrontTotal));

	return (
		<section
			aria-labelledby="cloth-cost-heading"
			className={cn(styles.surface, 'space-y-3 p-4')}
		>
			<div>
				<h3 className="text-muted-foreground" id="cloth-cost-heading">
					<fbt desc="Heading of the panel that shows whether cloth diapers have paid for themselves">
						Cloth diapers since the start
					</fbt>
				</h3>
				<p className="text-2xl leading-tight font-bold tabular-nums">
					{balance === null ? (
						<fbt desc="Cloth payback cannot be calculated without the comparison price and the relevant cloth costs">
							Payback not known yet
						</fbt>
					) : balance < 0 ? (
						<fbt desc="Estimated remaining cost before cloth diapers pay for themselves">
							<fbt:param name="amount">{money(-balance)}</fbt:param> to break
							even
						</fbt>
					) : (
						<fbt desc="Estimated net savings once cloth diapers have paid for themselves">
							<fbt:param name="amount">{money(balance)}</fbt:param> saved after
							costs
						</fbt>
					)}
				</p>
			</div>
			{earned !== null && (
				<div aria-hidden="true" className={styles.bar}>
					<span style={{ width: `${earned * 100}%` }} />
				</div>
			)}
			{balance === null ? (
				<p className="text-sm">
					<fbt desc="What to enter so that the cloth payback can be calculated">
						Enter what the cloth diapers cost, per use and up front, and log a
						purchase of disposables to compare with.
					</fbt>
				</p>
			) : cloth.breakEven ? (
				<p className="text-sm">
					<fbt desc="Month in which cloth diapers reached their estimated break-even point">
						Paid for themselves in{' '}
						<fbt:param name="month">{month(cloth.breakEven)}</fbt:param>
					</fbt>
				</p>
			) : (
				cloth.projection && (
					<p className="text-sm">
						<fbt desc="Projected month of the cloth break-even if recent use continues">
							Around{' '}
							<fbt:param name="month">{month(cloth.projection)}</fbt:param> if
							you keep going like the last 30 days
						</fbt>
					</p>
				)
			)}
			<dl className="space-y-1.5 text-sm">
				<Row value={number(cloth.uses)}>
					<fbt desc="Count label for cloth diaper uses over all time">
						Logged cloth uses
					</fbt>
				</Row>
				{cloth.avoided !== null && (
					<Row value={money(cloth.avoided)}>
						<fbt desc="Estimated amount that disposable diapers would have cost instead of cloth">
							Disposables saved
						</fbt>
					</Row>
				)}
				{cloth.usage.priced > 0 && (
					<Row value={money(cloth.usage.total)}>
						<fbt desc="Sum of known cloth running costs">Washing and use</fbt>
					</Row>
				)}
				{cloth.unpricedStashes < cloth.stashes && (
					<Row value={money(cloth.upfrontTotal)}>
						<fbt desc="Sum of known upfront amounts for cloth diapers">
							Bought for
						</fbt>
					</Row>
				)}
			</dl>
		</section>
	);
}

function Row({ children, value }: { children: ReactNode; value: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-4">
			<dt className="text-muted-foreground">{children}</dt>
			<dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
		</div>
	);
}
