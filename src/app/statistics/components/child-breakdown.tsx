'use client';

import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import { cn } from 'cn';

export interface ChildShare {
	id: string;
	label: ReactNode;
	/** Null groups entries of children that were removed. */
	profile: Profile | null;
	value: number;
}

/** Groups entries by child. Entries of unknown children come last. */
export function groupByChild<T extends { profileId?: string }>(
	items: readonly T[],
	profiles: readonly Profile[],
): { items: T[]; profile: Profile | null }[] {
	const profileIds = new Set(profiles.map((profile) => profile.id));
	return [
		...profiles.map((profile) => ({
			items: items.filter((item) => item.profileId === profile.id),
			profile,
		})),
		{
			items: items.filter((item) => !profileIds.has(item.profileId ?? '')),
			profile: null,
		},
	].filter((group) => group.items.length > 0);
}

/** One bar per child. Renders nothing if there is only one to show. */
export default function ChildBreakdown({ shares }: { shares: ChildShare[] }) {
	if (shares.length < 2) return null;
	const total = shares.reduce((sum, share) => sum + share.value, 0);

	return (
		<ul className="space-y-3">
			{shares.map(({ id, label, profile, value }) => (
				<li className="space-y-1.5" key={id}>
					<div className="flex items-baseline justify-between gap-4 text-sm">
						<span className="truncate">
							{profile?.name || (
								<fbt desc="Label for diaper costs and usage that belong to no current child">
									Other
								</fbt>
							)}
						</span>
						<span className="shrink-0 tabular-nums">{label}</span>
					</div>
					<div aria-hidden className="h-1.5 rounded-full bg-muted">
						<div
							className={cn(
								'h-full rounded-full',
								profile?.color || 'bg-slate-500',
							)}
							style={{ width: `${total > 0 ? (value / total) * 100 : 0}%` }}
						/>
					</div>
				</li>
			))}
		</ul>
	);
}
