import type { JSX } from 'react';
import type { DiaperChange } from '@/types/diaper';
import type { DateRange } from '@/utils/get-range-dates';
import { cn } from 'cn';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DeferredSection from './deferred-section';
import DiaperPottyActivityChart from './diaper-potty-activity-chart';
import DiaperYearlyActivity from './diaper-yearly-activity';

interface DiaperActivityProps {
	className?: string;
	diaperChanges: DiaperChange[];
	primaryRange: DateRange;
	secondaryRange?: DateRange;
}

export default function DiaperActivity({
	className,
	diaperChanges,
	primaryRange,
	secondaryRange,
}: DiaperActivityProps): JSX.Element {
	return (
		<Card className={cn('gap-0 py-0', className)}>
			<CardHeader className="p-4 pb-2">
				<CardTitle className="text-base">
					<fbt desc="Title for the diaper activity card showing Activity and Yearly tabs">
						Diaper Activity
					</fbt>
				</CardTitle>
				<CardDescription>
					<fbt desc="Description for the diaper activity card">
						Visualize diaper changes and potty hits.
					</fbt>
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				<Tabs className="w-full" defaultValue="activity">
					<div className="px-4 pt-2">
						<TabsList className="flex w-full mb-2">
							<TabsTrigger value="activity">
								<fbt desc="Label for the activity tab in diaper stats">
									Activity
								</fbt>
							</TabsTrigger>
							<TabsTrigger value="yearly">
								<fbt desc="Label for the yearly tab in diaper stats">
									Yearly
								</fbt>
							</TabsTrigger>
						</TabsList>
					</div>

					<TabsContent className="mt-0" value="activity">
						<DeferredSection fallback={<Skeleton className="h-64 px-4 pb-4" />}>
							<DiaperPottyActivityChart
								className="px-4 pb-4"
								diaperChanges={diaperChanges}
								primaryRange={primaryRange}
								secondaryRange={secondaryRange}
							/>
						</DeferredSection>
					</TabsContent>
					<TabsContent className="mt-0" value="yearly">
						<DeferredSection fallback={<Skeleton className="h-64 px-4 pb-4" />}>
							<div className="px-4 pb-4">
								<DiaperYearlyActivity diaperChanges={diaperChanges} />
							</div>
						</DeferredSection>
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	);
}
