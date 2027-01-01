'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { useGrowthMeasurementsSnapshot } from '@/hooks/use-growth-measurements';
import DeferredSection from './deferred-section';
import GrowthChart from './growth-chart';
import NoDataMessage from './no-data-message';

export default function GrowthTab() {
	const measurements = useGrowthMeasurementsSnapshot();

	if (measurements.length === 0) {
		return (
			<NoDataMessage>
				<fbt desc="Message shown when no growth data is available">
					No growth data available.
				</fbt>
			</NoDataMessage>
		);
	}

	return (
		<DeferredSection
			fallback={
				<div className="space-y-4">
					<Skeleton className="h-64" />
					<Skeleton className="h-64" />
					<Skeleton className="h-64" />
				</div>
			}
		>
			<GrowthChart measurements={measurements} />
		</DeferredSection>
	);
}
