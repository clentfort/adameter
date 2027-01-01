import type { DiaperChange } from '@/types/diaper';
import { useLanguage } from '@/contexts/i18n-context';
import { useCurrency } from '@/hooks/use-currency';
import { formatCurrency } from '@/utils/format-currency';
import { isSavedByPotty } from '../utils/potty';
import ComparisonValue from './comparison-value';
import StatsCard, { StatHeadline } from './stats-card';

interface PottySavingsStatsProps {
	className?: string;
	comparisonDiaperChanges?: DiaperChange[];
	diaperChanges: DiaperChange[];
	/** Average price of a disposable diaper. */
	referencePrice: number;
}

function countSavedDiapers(changes: DiaperChange[]) {
	return changes.filter(isSavedByPotty).length;
}

/** Renders nothing without potty hits in the range or its comparison. */
export default function PottySavingsStats({
	className,
	comparisonDiaperChanges,
	diaperChanges = [],
	referencePrice,
}: PottySavingsStatsProps) {
	const [currency] = useCurrency();
	const { locale } = useLanguage();

	const savings = countSavedDiapers(diaperChanges) * referencePrice;
	const prevSavings = comparisonDiaperChanges
		? countSavedDiapers(comparisonDiaperChanges) * referencePrice
		: undefined;
	if (!savings && !prevSavings) return null;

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
