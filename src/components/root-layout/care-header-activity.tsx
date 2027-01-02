import type { ReactNode } from 'react';
import type { useCareActivity } from '@/hooks/use-care-activity';
import type { RunningFeeding } from '@/types/active-session';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { ChevronRight, Droplet } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import { careFeedingHref } from '@/app/feeding/care-feeding-view';
import PumpingSideLabel from '@/app/feeding/components/pumping-side-label';
import { childColor } from '@/components/care/child-color';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { profileSchema } from '@/types/profile';
import { formatDurationShort } from '@/utils/format-duration-short';
import styles from './care-header.module.css';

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
	color?: string;
	detail: ReactNode;
	name: ReactNode;
	profileId?: string;
};

export default function CareHeaderActivity({
	children,
	feedings,
	onSelectProfile,
	pumps,
	selectedProfileId,
}: ReturnType<typeof useCareActivity> & {
	children: ReactNode[];
	onSelectProfile: (id: string) => void;
	selectedProfileId?: string;
}) {
	const store = useStore();
	const shelf = useRef<HTMLDivElement>(null);
	const [now, setNow] = useState<number>();
	const ordered = [...feedings].sort(
		(a, b) =>
			Number(b.profile.id === selectedProfileId) -
			Number(a.profile.id === selectedProfileId),
	);
	const firstFeed = ordered[0]?.profile.id;
	const leadingTimer = firstFeed
		? `feeding:${firstFeed}`
		: pumps.length
			? 'pumping'
			: undefined;
	const hasActivity = leadingTimer !== undefined;
	const hasCards = hasActivity || children.length > 0;
	useLayoutEffect(() => {
		// Reset after the leading card changes, not when another card is added
		// further along the strip. Otherwise scroll-snap can hide a new lead card.
		if (shelf.current) shelf.current.scrollLeft = 0;
	}, [leadingTimer, selectedProfileId]);

	useEffect(() => {
		if (!hasActivity) return;
		const tick = () => setNow(Date.now());
		tick();
		const timer = window.setInterval(tick, 1000);
		return () => window.clearInterval(timer);
	}, [hasActivity]);

	const items: ActivityLink[] = ordered.map(({ profile, session }) => ({
		color: profile.color,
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

	const renderLink = ({ color, detail, name, profileId }: ActivityLink) => (
		<Link
			className={styles.activityLink}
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
			}}
			prefetch={false}
		>
			<span
				className={cn(styles.cardValue, 'flex min-w-0 items-baseline gap-1.5')}
			>
				{profileId ? (
					<span
						aria-hidden="true"
						className={styles.profileDot}
						style={childColor(color)}
					/>
				) : (
					<Droplet
						aria-hidden="true"
						className="size-3.5 shrink-0 self-center"
					/>
				)}
				<span className="min-w-0">{name}</span>
				<ChevronRight
					aria-hidden="true"
					className="ms-auto size-4 shrink-0 self-center rtl:rotate-180"
				/>
			</span>{' '}
			<span className={cn(styles.cardDetail, 'flex flex-wrap gap-x-2')}>
				{detail}
			</span>
		</Link>
	);

	return (
		<div
			aria-hidden={!hasCards || undefined}
			aria-label={fbs(
				'Care overview',
				'Accessible label for the swipeable row of live timers and recent care',
			)}
			className={styles.activityShelf}
			data-testid={hasActivity ? 'care-activity' : 'care-last-entries'}
			ref={shelf}
			role="region"
			tabIndex={hasCards ? 0 : undefined}
		>
			{items.map(renderLink)}
			{children}
		</div>
	);
}
