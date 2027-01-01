import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import type { CareFeature } from './care-dialog';
import { cn } from 'cn';
import { Plus } from 'lucide-react';
import { useId } from 'react';
import HistoryRangeSelector from '@/components/history-range-selector';
import { Button } from '@/components/ui/button';
import { careChildName } from './care-dialog';
import styles from './care.module.css';
import { childColor } from './child-color';

/** Shown in place of the controls when the browsed child doesn't track this. */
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
	const tracked = profiles.filter((child) => child[feature]);
	return (
		<section
			aria-labelledby={titleId}
			className={cn(styles.surface, 'space-y-3 p-4')}
		>
			<h2 className="text-base leading-snug font-medium" id={titleId}>
				{description}
			</h2>
			{tracked.length > 0 ? (
				tracked.map((child) => (
					<button
						className={cn(
							styles.child,
							'flex min-h-12 w-full items-center justify-center rounded-xl px-4 py-2 font-semibold',
						)}
						key={child.id}
						onClick={() => onAdd(child.id)}
						style={childColor(child.color)}
						type="button"
					>
						<fbt desc="Action to open a care entry form with a named eligible child selected">
							Add entry for{' '}
							<fbt:param name="child">{careChildName(child)}</fbt:param>
						</fbt>
					</button>
				))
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
	from,
	onAdd,
	setRange,
	title,
	to,
}: {
	from: string | null;
	onAdd: () => void;
	setRange?: (from: string, to: string) => void;
	title: ReactNode;
	to: string | null;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<h2 className="text-xl font-semibold">{title}</h2>
			<div className="flex items-center gap-2 [&_button]:min-h-11 [&_button]:rounded-xl [&_button]:border-0 [&_button]:bg-(--care-surface) [&_button]:px-3 [&_button]:shadow-none">
				{setRange && (
					<HistoryRangeSelector
						compact
						from={from}
						onRangeChange={setRange}
						to={to}
					/>
				)}
				<Button onClick={onAdd} type="button" variant="outline">
					<Plus aria-hidden="true" />
					<fbt common>Add Entry</fbt>
				</Button>
			</div>
		</div>
	);
}
