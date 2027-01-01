'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useProfile } from '@/hooks/use-profile';
import HouseholdCosts from './household-costs';
import StatisticsDetails from './statistics-details';
import StatisticsOverview from './statistics-overview';

const linkClass =
	'flex min-h-11 items-center gap-2 font-medium hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring';

export default function PreviewStatisticsPage() {
	const view = useSearchParams()?.get('view');
	if (view === 'costs') {
		return (
			<div className="mx-auto w-full max-w-2xl pb-8">
				<OverviewLink />
				<HouseholdCosts />
			</div>
		);
	}

	return (
		<div className="mx-auto w-full max-w-2xl pb-8">
			{view === 'details' ? <OverviewLink /> : null}
			<ChildStatistics details={view === 'details'} />
		</div>
	);
}

function OverviewLink() {
	return (
		<Link className={`w-fit ${linkClass} text-sm`} href="/statistics">
			<ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
			<fbt desc="Back link to the child statistics overview">
				Statistics overview
			</fbt>
		</Link>
	);
}

function ChildStatistics({ details }: { details: boolean }) {
	const [profile] = useProfile();
	const childName = profile?.name?.trim() || (
		<fbt desc="Heading fallback when the selected child has no name">
			Child statistics
		</fbt>
	);

	return (
		<>
			<header className="mb-4 mt-2">
				<h1 className="break-words text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
					{childName}
				</h1>
			</header>
			{profile ? (
				details ? (
					<StatisticsDetails key={profile.id} profile={profile} />
				) : (
					<StatisticsOverview key={profile.id} profile={profile} />
				)
			) : (
				<p className="my-5 text-muted-foreground">
					<fbt desc="Help when statistics cannot show a child because no profile is selected">
						Select a child to see their care activity.
					</fbt>
				</p>
			)}
			<div className="mt-5 divide-y border-y">
				{!details && (
					<StatisticsLink href="/statistics?view=details">
						<fbt desc="Link to child statistics charts and records">
							Activity, records and growth
						</fbt>
					</StatisticsLink>
				)}
				<StatisticsLink href="/statistics?view=costs">
					<fbt desc="Link from child statistics to diaper finances for all children">
						Household diaper costs
					</fbt>
				</StatisticsLink>
			</div>
		</>
	);
}

function StatisticsLink({
	children,
	href,
}: {
	children: ReactNode;
	href: string;
}) {
	return (
		<Link
			className={`${linkClass} justify-between py-2`}
			href={href}
			prefetch={false}
		>
			{children}
			<ChevronRight
				aria-hidden="true"
				className="size-4 shrink-0 rtl:rotate-180"
			/>
		</Link>
	);
}
