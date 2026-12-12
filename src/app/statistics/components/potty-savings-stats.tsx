import type { DiaperChange } from '@/types/diaper';
import type { DisposableChange } from '../utils/diaper-savings';
import { useMemo } from 'react';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { formatCurrency } from '@/utils/format-currency';
import { getDisposableAverages, isSavedByPotty } from '../utils/diaper-savings';
import ComparisonValue from './comparison-value';
import StatsCard, { StatHeadline } from './stats-card';

interface PottySavingsStatsProps {
	className?: string;
	comparisonDiaperChanges?: DiaperChange[];
	diaperChanges: DiaperChange[];
	disposableChanges: DisposableChange[];
}

function calculatePottySavings(
	diaperChanges: DiaperChange[],
	disposableChanges: DisposableChange[],
) {
	const events = diaperChanges.filter(isSavedByPotty);
	if (!events.length) return 0;
	const averages = getDisposableAverages(events, disposableChanges);
	return events.reduce(
		(total, event) => total + (averages.get(Date.parse(event.timestamp)) ?? 0),
		0,
	);
}

export default function PottySavingsStats({
	className,
	comparisonDiaperChanges,
	diaperChanges = [],
	disposableChanges = [],
}: PottySavingsStatsProps) {
	const [currency] = useCurrency();
	const { locale } = useLanguage();

	const savings = useMemo(
		() => calculatePottySavings(diaperChanges, disposableChanges),
		[diaperChanges, disposableChanges],
	);

	const prevSavings = useMemo(
		() =>
			comparisonDiaperChanges
				? calculatePottySavings(comparisonDiaperChanges, disposableChanges)
				: undefined,
		[comparisonDiaperChanges, disposableChanges],
	);

	const formattedSavings = formatCurrency(savings, currency, locale);

	return (
		<StatsCard
			className={className}
			title={<fbt desc="Title for the potty savings stat">Potty Savings</fbt>}
		>
			<StatHeadline
				comparison={
					prevSavings !== undefined && (
						<ComparisonValue current={savings} previous={prevSavings} />
					)
				}
				value={
					<span className="text-green-700 dark:text-green-400">
						{formattedSavings}
					</span>
				}
			/>
			<div className="text-xs text-muted-foreground mt-1">
				<fbt desc="Description of how potty savings are calculated">
					Estimated savings from successful potty hits.
				</fbt>
			</div>
		</StatsCard>
	);
}
