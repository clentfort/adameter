import type { RunningFeeding } from '@/types/active-session';
import type { Profile } from '@/types/profile';
import { cn } from 'cn';
import { isSameDay, isSameYear } from 'date-fns';
import { fbs } from 'fbtee';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId, useMemo } from 'react';
import { useTable } from 'tinybase/ui-react';
import { careChildName } from '@/components/care/care-dialog';
import styles from '@/components/care/care.module.css';
import { childColor } from '@/components/care/child-color';
import { useLanguage } from '@/contexts/i18n-context';
import { useCareActivity } from '@/hooks/use-care-activity';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { useTimeFormat } from '@/hooks/use-time-format';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { formatDurationShort } from '@/utils/format-duration-short';

/** A short, actionable household view instead of an explanation about tracking. */
export default function FeedingOverview({
	onSwitch,
}: {
	onSwitch: () => void;
}) {
	const titleId = useId();
	const profiles = useProfilesSnapshot();
	const [selectedId, selectProfile] = useSelectedProfileId();
	const { feedings } = useCareActivity();
	const history = useTable(TABLE_IDS.FEEDING_SESSIONS);
	const latestByChild = useMemo(() => {
		const latest = new Map<string, number>();
		for (const { endTime, profileId } of Object.values(history)) {
			if (typeof profileId !== 'string' || typeof endTime !== 'string')
				continue;
			const time = Date.parse(endTime);
			if (
				Number.isFinite(time) &&
				time > (latest.get(profileId) ?? -Infinity)
			) {
				latest.set(profileId, time);
			}
		}
		return latest;
	}, [history]);

	const running = new Map(
		feedings.map(({ profile, session }, order) => [
			profile.id,
			{ order, session },
		]),
	);
	const siblings = profiles
		.filter(
			({ id, trackFeeding }) =>
				id !== selectedId && (trackFeeding || running.has(id)),
		)
		.sort(
			(a, b) =>
				(running.get(a.id)?.order ?? feedings.length) -
				(running.get(b.id)?.order ?? feedings.length),
		);

	if (!siblings.length) {
		return (
			<Link
				className={cn(
					styles.surface,
					'flex min-h-12 items-center justify-between gap-3 px-4 font-medium',
				)}
				href="/settings/children"
			>
				<fbt desc="Link to child settings from the feeding overview with no children to show">
					Set up feeding tracking
				</fbt>
				<ChevronRight
					aria-hidden="true"
					className="size-5 shrink-0 text-muted-foreground"
				/>
			</Link>
		);
	}

	return (
		<section aria-labelledby={titleId} className="space-y-2">
			<h2 className="px-1 text-lg font-semibold" id={titleId}>
				<fbt desc="Heading of the overview of other children's current or last feedings">
					Feeding overview
				</fbt>
			</h2>
			<ul className={cn(styles.surface, 'divide-y divide-(--care-line)')}>
				{siblings.map((profile) => (
					<li key={profile.id}>
						<ChildFeeding
							latest={latestByChild.get(profile.id)}
							onSelect={() => {
								selectProfile(profile.id);
								onSwitch();
							}}
							profile={profile}
							session={running.get(profile.id)?.session}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}

function ChildFeeding({
	latest,
	onSelect,
	profile,
	session,
}: {
	latest?: number;
	onSelect: () => void;
	profile: Profile;
	session?: RunningFeeding;
}) {
	const statusId = useId();
	const name = careChildName(profile);
	return (
		<button
			aria-describedby={statusId}
			aria-label={fbs(
				`Switch to ${fbs.param('child', String(name))}`,
				'Button to switch the browsed child to a profile that tracks feeding',
			)}
			className="flex min-h-16 w-full items-center gap-3 rounded-xl px-4 py-2 text-start hover:bg-(--care-press) focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
			onClick={onSelect}
			style={childColor(profile.color)}
			type="button"
		>
			<span
				aria-hidden="true"
				className={cn(styles.childDot, 'size-3 shrink-0 rounded-full')}
			/>
			<span className="min-w-0 flex-1 wrap-anywhere">
				<span className="block font-semibold">{name}</span>
				<span
					className="block text-sm leading-snug text-muted-foreground"
					id={statusId}
				>
					{session ? (
						<ActiveFeed session={session} />
					) : (
						<LastFeed time={latest} />
					)}
				</span>
			</span>
			<ChevronRight
				aria-hidden="true"
				className="size-5 shrink-0 text-muted-foreground"
			/>
		</button>
	);
}

function ActiveFeed({ session }: { session: RunningFeeding }) {
	const elapsed = useElapsedTime(session.startTime);
	return (
		<span
			className={cn(
				styles.feeding,
				'flex flex-wrap gap-x-2 font-semibold text-(--section)',
			)}
		>
			<span>
				{session.type === 'bottle' ? (
					<fbt desc="Status of a running bottle feed in the feeding overview">
						Bottle in progress
					</fbt>
				) : (
					<fbt desc="Status of a running breastfeed in the feeding overview">
						Nursing now
					</fbt>
				)}
			</span>
			<span className="tabular-nums">{formatDurationShort(elapsed)}</span>
		</span>
	);
}

function LastFeed({ time }: { time?: number }) {
	const { locale } = useLanguage();
	const [timeFormat] = useTimeFormat();
	if (time === undefined) {
		return (
			<fbt desc="Shown in the header when no feeding was logged for this child yet">
				No feeding yet
			</fbt>
		);
	}
	if (isSameDay(time, Date.now())) {
		const formatted = new Intl.DateTimeFormat(locale, {
			hour: 'numeric',
			hour12: timeFormat === '12h',
			minute: '2-digit',
		}).format(time);
		return (
			<fbt desc="Last feeding of another child, recorded today">
				Last fed at <fbt:param name="time">{formatted}</fbt:param>
			</fbt>
		);
	}
	const formatted = new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		year: isSameYear(time, Date.now()) ? undefined : 'numeric',
	}).format(time);
	return (
		<fbt desc="Last feeding of another child, recorded before today">
			Last fed on <fbt:param name="date">{formatted}</fbt:param>
		</fbt>
	);
}
