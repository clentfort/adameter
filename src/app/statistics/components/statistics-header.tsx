import type { CSSProperties, JSX, ReactNode } from 'react';
import type { StatisticsTab } from '../hooks/use-statistics-tab';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

interface StatisticsHeaderProps {
	/** Shown next to the title, for tabs that depend on a time range. */
	rangePicker?: ReactNode;
	tabs: StatisticsTab[];
}

function TabLabel({ tab }: { tab: StatisticsTab }) {
	switch (tab) {
		case 'feeding':
			return <fbt desc="Label for the feeding tab in statistics">Feeding</fbt>;
		case 'diapers':
			return <fbt desc="Label for the diapers tab in statistics">Diapers</fbt>;
		case 'costs':
			return <fbt desc="Label for the costs tab in statistics">Costs</fbt>;
		case 'growth':
			return <fbt desc="Label for the growth tab in statistics">Growth</fbt>;
	}
}

export default function StatisticsHeader({
	rangePicker,
	tabs,
}: StatisticsHeaderProps): JSX.Element {
	return (
		<div
			className="flex flex-col gap-3 mb-6 sticky z-30 bg-background -mx-4 px-4 py-3 border-b shadow-sm transition-all"
			style={
				{
					top: `calc(var(--header-height-expanded) - (var(--header-height-expanded) - var(--header-height-sticky)) * var(--header-scroll-progress))`,
				} as CSSProperties
			}
		>
			<div className="flex justify-between items-start gap-4 min-h-9">
				<h2 className="text-xl font-semibold pt-1">
					<fbt desc="Title for the statistics page">Statistics</fbt>
				</h2>
				{rangePicker}
			</div>
			<TabsList className="flex w-full">
				{tabs.map((tab) => (
					<TabsTrigger key={tab} value={tab}>
						<TabLabel tab={tab} />
					</TabsTrigger>
				))}
			</TabsList>
		</div>
	);
}
