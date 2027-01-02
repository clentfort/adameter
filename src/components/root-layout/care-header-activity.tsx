import type { ReactNode } from 'react';
import type { useCareActivity } from '@/hooks/use-care-activity';
import type { RunningFeeding } from '@/types/active-session';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useId, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import { careFeedingHref } from '@/app/feeding/care-feeding-view';
import PumpingSideLabel from '@/app/feeding/components/pumping-side-label';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { profileSchema } from '@/types/profile';
import { formatDurationShort } from '@/utils/format-duration-short';
import styles from './care-header.module.css';

const COMPACT_SLOTS = 4;

function FeedingKind({ session }: { session: RunningFeeding }) {
	if (session.type === 'bottle') {
		return (
			<fbt desc="Label that shows that there is a bottle feeding in progress">
				Bottle
			</fbt>
		);
	}
	return session.breast === 'left' ? (
		<fbt desc="Label that shows that there is a feeding session in progress with the left breast">
			Left Breast
		</fbt>
	) : (
		<fbt desc="Label that shows that there is a feeding session in progress with the right breast">
			Right Breast
		</fbt>
	);
}

function Elapsed({ now, startTime }: { now?: number; startTime: string }) {
	const started = Date.parse(startTime);
	const seconds = Math.max(0, Math.floor(((now ?? started) - started) / 1000));
	return (
		<span className="font-semibold tabular-nums">
			{formatDurationShort({
				minutes: Math.floor(seconds / 60),
				seconds: seconds % 60,
			})}
		</span>
	);
}

type ActivityLink = {
	detail: ReactNode;
	name: ReactNode;
	profileId?: string;
};

export default function CareHeaderActivity({
	feedings,
	onSelectProfile,
	pumps,
	selectedProfileId,
}: ReturnType<typeof useCareActivity> & {
	onSelectProfile: (id: string) => void;
	selectedProfileId?: string;
}) {
	const store = useStore();
	const overflowId = useId();
	const [open, setOpen] = useState(false);
	const [now, setNow] = useState<number>();
	useEffect(() => {
		const tick = () => setNow(Date.now());
		tick();
		const timer = window.setInterval(tick, 1000);
		return () => window.clearInterval(timer);
	}, []);

	const ordered = [...feedings].sort(
		(a, b) =>
			Number(b.profile.id === selectedProfileId) -
			Number(a.profile.id === selectedProfileId),
	);
	const items: ActivityLink[] = ordered.map(({ profile, session }) => ({
		detail: (
			<>
				<span>
					<FeedingKind session={session} />
				</span>{' '}
				<Elapsed now={now} startTime={session.startTime} />
			</>
		),
		name:
			profile.name?.trim() ||
			fbs('Child', 'Fallback name in the navigation child picker'),
		profileId: profile.id,
	}));
	if (pumps.length) {
		items.push({
			detail: pumps.map(({ side, startTime }) => (
				<Fragment key={side}>
					<span className="inline-flex flex-wrap gap-x-1.5">
						<PumpingSideLabel side={side} />{' '}
						<Elapsed now={now} startTime={startTime} />
					</span>{' '}
				</Fragment>
			)),
			name: (
				<fbt desc="Label that shows that a breast is being pumped">Pumping</fbt>
			),
		});
	}

	// The disclosure takes one slot, leaving at most two rows of compact links.
	const compactCount =
		items.length > COMPACT_SLOTS ? COMPACT_SLOTS - 1 : COMPACT_SLOTS;
	const hidden = items.slice(compactCount);
	const renderLink = ({ detail, name, profileId }: ActivityLink) => (
		<Link
			className={cn(
				styles.activityLink,
				'block min-h-11 min-w-0 rounded-lg px-2.5 py-1.5 wrap-anywhere',
			)}
			href={careFeedingHref(profileId === undefined ? 'pumping' : 'feeding')}
			key={profileId === undefined ? 'pumping' : `feeding:${profileId}`}
			onNavigate={(event) => {
				if (profileId !== undefined) {
					// Synchronization can delete a child between rendering and activating the link.
					if (
						!store?.hasRow(TABLE_IDS.PROFILES, profileId) ||
						!profileSchema.safeParse({
							...store.getRow(TABLE_IDS.PROFILES, profileId),
							id: profileId,
						}).success
					) {
						event.preventDefault();
						return;
					}
					if (profileId !== selectedProfileId) onSelectProfile(profileId);
				}
				setOpen(false);
			}}
			prefetch={false}
		>
			<span className="flex min-w-0 items-baseline gap-1.5 text-sm leading-tight font-bold">
				<span
					aria-hidden="true"
					className="size-1.5 shrink-0 self-center rounded-full bg-current"
				/>
				<span className="min-w-0">{name}</span>
			</span>{' '}
			<span className="flex flex-wrap gap-x-2 pt-0.5 text-sm leading-tight">
				{detail}
			</span>
		</Link>
	);

	return (
		<div className="mt-3" data-testid="care-activity">
			<div
				className={cn(
					'grid gap-1.5',
					items.length > 1 ? 'grid-cols-2' : 'grid-cols-1',
				)}
			>
				{items.slice(0, compactCount).map(renderLink)}
				{hidden.length > 0 && (
					<button
						aria-controls={overflowId}
						aria-expanded={open}
						className={cn(
							styles.activityLink,
							'flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-left text-sm font-bold wrap-anywhere',
						)}
						onClick={() => setOpen(!open)}
						type="button"
					>
						<span>
							<fbt desc="Disclosure button showing how many more active care items are not in the compact header">
								+<fbt:param name="count">{hidden.length}</fbt:param> active
							</fbt>
						</span>
						<ChevronDown
							aria-hidden="true"
							className={cn('size-4 shrink-0', open && 'rotate-180')}
						/>
					</button>
				)}
			</div>
			{hidden.length > 0 && (
				<div className={styles.activityOverflow} hidden={!open} id={overflowId}>
					{open && hidden.map(renderLink)}
				</div>
			)}
		</div>
	);
}
