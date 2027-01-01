import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import type { CareFeature } from './care-draft-child';
import { useId } from 'react';
import HistoryRangeSelector from '@/components/history-range-selector';
import { Button } from '@/components/ui/button';
import { careChildName } from './care-draft-child';

export function CareUnavailable({
	description,
	feature,
	onAdd,
	profiles,
}: {
	description: ReactNode;
	feature: CareFeature;
	onAdd: (id: string) => void;
	profiles: Profile[];
}) {
	const titleId = useId();
	return (
		<section aria-labelledby={titleId} className="space-y-2 border-y py-3">
			<h2 className="text-base font-medium" id={titleId}>
				{description}
			</h2>
			{profiles.some((child) => child[feature]) ? (
				<ul className="divide-y">
					{profiles
						.filter((child) => child[feature])
						.map((child) => (
							<li key={child.id}>
								<Button
									className="min-h-11 w-full justify-start whitespace-normal px-0 text-left"
									onClick={() => onAdd(child.id)}
									type="button"
									variant="ghost"
								>
									<fbt desc="Action to open a care entry form with a named eligible child selected">
										Add entry for{' '}
										<fbt:param name="child">{careChildName(child)}</fbt:param>
									</fbt>
								</Button>
							</li>
						))}
				</ul>
			) : (
				<p className="text-sm text-muted-foreground">
					<fbt desc="Help shown on a care page when no child tracks that kind of entry">
						Turn on tracking in a child’s profile to add entries here.
					</fbt>
				</p>
			)}
		</section>
	);
}

export function CareHistoryHeader({
	child,
	from,
	onAdd,
	setRange,
	to,
}: {
	child: Profile;
	from: string | null;
	onAdd: () => void;
	setRange: (from: string, to: string) => void;
	to: string | null;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<h2 className="text-base font-medium">
				<fbt desc="Heading of a care history section, naming the browsed child">
					History for <fbt:param name="child">{careChildName(child)}</fbt:param>
				</fbt>
			</h2>
			<div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11">
				<HistoryRangeSelector from={from} onRangeChange={setRange} to={to} />
				<Button onClick={onAdd} type="button" variant="outline">
					<fbt common>Add Entry</fbt>
				</Button>
			</div>
		</div>
	);
}
