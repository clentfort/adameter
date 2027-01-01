'use client';

import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import type { StatisticsRange } from '../hooks/use-statistics-range-data';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DeferredSection from './deferred-section';
import DiaperBrandStats from './diaper-brand-stats';
import DiaperCostChart from './diaper-cost-chart';

interface DiaperProductBreakdownProps extends StatisticsRange {
	changes: DiaperChange[];
	currentChanges: DiaperChange[];
	products: DiaperProduct[];
}

export default function DiaperProductBreakdown({
	changes,
	currentChanges,
	primary,
	products,
	secondary,
}: DiaperProductBreakdownProps) {
	return (
		<Card className="gap-2 py-4">
			<CardHeader className="px-4">
				<CardTitle className="text-base">
					<fbt desc="Title for the card that breaks down diaper costs and usage by product">
						By product
					</fbt>
				</CardTitle>
			</CardHeader>
			<CardContent className="px-4">
				<Tabs className="w-full" defaultValue="cost">
					<TabsList className="flex w-full">
						<TabsTrigger value="cost">
							<fbt desc="Label for the cost tab in diaper stats">Cost</fbt>
						</TabsTrigger>
						<TabsTrigger value="usage">
							<fbt desc="Label for the tab showing how often each diaper product was used">
								Usage
							</fbt>
						</TabsTrigger>
					</TabsList>
					<TabsContent value="cost">
						<DeferredSection fallback={<Skeleton className="h-64" />}>
							<DiaperCostChart
								diaperChanges={changes}
								primaryRange={primary}
								products={products}
								secondaryRange={secondary}
							/>
						</DeferredSection>
					</TabsContent>
					<TabsContent value="usage">
						<DiaperBrandStats
							diaperChanges={currentChanges}
							products={products}
						/>
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	);
}
