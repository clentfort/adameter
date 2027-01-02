'use client';

import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import { cn } from 'cn';
import { formatDistanceToNowStrict, isSameDay } from 'date-fns';
import { fbs } from 'fbtee';
import { ChevronDown, Settings } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
	careFeedingHref,
	getCareFeedingView,
} from '@/app/feeding/care-feeding-view';
import care from '@/components/care/care.module.css';
import { childColor } from '@/components/care/child-color';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLanguage } from '@/contexts/i18n-context';
import { useCareActivity } from '@/hooks/use-care-activity';
import { useLatestDiaperChangeRecord } from '@/hooks/use-diaper-changes';
import { useLatestFeedingSessionRecord } from '@/hooks/use-feeding-sessions';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { useTimeFormat } from '@/hooks/use-time-format';
import { useTodayDiaperStats } from '@/hooks/use-today-diaper-stats';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import CareHeaderActivity from './care-header-activity';
import styles from './care-header.module.css';
import { pages } from './navigation-pages';

const PUMPING_HREF = careFeedingHref('pumping');

const TAB_TONES: Record<string, string> = {
	'/diaper': care.diapers,
	'/feeding': care.feeding,
	'/growth': care.growth,
	[PUMPING_HREF]: care.feeding,
};

const carePages = pages.flatMap<(typeof pages)[number]>(
	({ icon, label, path }) => {
		if (path === '/feeding') {
			return [
				{
					icon,
					label: () => (
						<fbt desc="Preview navigation label for tracking breast and bottle feeds">
							Feeding
						</fbt>
					),
					path,
				},
				{
					icon: '💧',
					label: () => (
						<fbt desc="Tab for the household's pumping timers and history">
							Pumping
						</fbt>
					),
					path: PUMPING_HREF,
				},
			];
		}
		if (path === '/statistics') {
			return [
				{
					icon,
					label: () => (
						<fbt desc="Short preview navigation label for the child statistics overview">
							Statistics
						</fbt>
					),
					path,
				},
			];
		}
		return [{ icon, label, path }];
	},
);

function ChildPicker({
	onChange,
	profile,
	profiles,
}: {
	onChange: (id: string) => void;
	profile: Profile;
	profiles: Profile[];
}) {
	const nameOf = (child: Profile) =>
		child.name || fbs('Child', 'Fallback name in the navigation child picker');

	if (profiles.length < 2) {
		return (
			<p className="min-w-0 truncate text-xl font-bold">{nameOf(profile)}</p>
		);
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={cn(
					styles.heroButton,
					'flex min-h-11 min-w-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-4',
				)}
			>
				<span className="min-w-0 truncate text-xl font-bold">
					{nameOf(profile)}
				</span>
				<ChevronDown aria-hidden="true" className="size-5 shrink-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-max max-w-[min(18rem,90vw)] min-w-44 rounded-xl">
				<DropdownMenuRadioGroup onValueChange={onChange} value={profile.id}>
					{profiles.map((child) => (
						<DropdownMenuRadioItem
							className="min-h-12 gap-3 pl-3 text-base font-medium"
							closeOnClick
							key={child.id}
							style={childColor(child.color)}
							value={child.id}
						>
							<span
								aria-hidden="true"
								className={cn(care.childDot, 'size-4 shrink-0 rounded-full')}
							/>
							<span className="flex-1 wrap-anywhere">{nameOf(child)}</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function Signal({
	children,
	icon,
	value,
}: {
	children: ReactNode;
	icon: string;
	value: ReactNode;
}) {
	return (
		<div className="min-w-0">
			<p
				className={cn(
					styles.since,
					'flex items-baseline gap-1.5 leading-tight font-bold tracking-tight',
				)}
			>
				<span aria-hidden="true" className="text-[0.75em]">
					{icon}
				</span>
				<span className="min-w-0 tabular-nums">{value}</span>
			</p>
			<p className={cn(styles.at, 'leading-snug')}>{children}</p>
		</div>
	);
}

function useSince(timestamp?: string) {
	const { locale } = useLanguage();
	const [timeFormat] = useTimeFormat();
	const [, setTick] = useState(0);
	useEffect(() => {
		if (!timestamp) return;
		const timer = window.setInterval(() => setTick((tick) => tick + 1), 20_000);
		return () => window.clearInterval(timer);
	}, [timestamp]);

	const time = timestamp ? Date.parse(timestamp) : Number.NaN;
	if (Number.isNaN(time)) return undefined;

	const seconds = Math.max(0, (Date.now() - time) / 1000);
	return {
		at: new Intl.DateTimeFormat(
			locale,
			isSameDay(time, Date.now()) || seconds < 43_200
				? { hour: 'numeric', hour12: timeFormat === '12h', minute: '2-digit' }
				: { day: 'numeric', month: 'short' },
		).format(time),
		elapsed:
			seconds < 60
				? fbs('Just now', 'Time since an entry that is less than a minute old')
				: seconds < 86_400
					? formatDurationAbbreviated(seconds)
					: formatDistanceToNowStrict(time, { unit: 'day' }),
		isRecent: isSameDay(time, Date.now()) || seconds < 43_200,
	};
}

function LastFeeding() {
	const since = useSince(useLatestFeedingSessionRecord()?.endTime);
	return (
		<Signal icon="🍼" value={since?.elapsed ?? '–'}>
			{!since ? (
				<fbt desc="Shown in the header when no feeding was logged for this child yet">
					No feeding yet
				</fbt>
			) : since.isRecent ? (
				<fbt desc="Clock time of the last feeding, below how long ago it was">
					Fed at <fbt:param name="time">{since.at}</fbt:param>
				</fbt>
			) : (
				<fbt desc="Date of the last feeding, below how long ago it was">
					Fed on <fbt:param name="date">{since.at}</fbt:param>
				</fbt>
			)}
		</Signal>
	);
}

function LastDiaper() {
	const since = useSince(useLatestDiaperChangeRecord()?.timestamp);
	return (
		<Signal icon="👶" value={since?.elapsed ?? '–'}>
			{!since ? (
				<fbt desc="Shown in the header when no diaper change was logged for this child yet">
					No diaper yet
				</fbt>
			) : since.isRecent ? (
				<fbt desc="Clock time of the last diaper change, below how long ago it was">
					Changed at <fbt:param name="time">{since.at}</fbt:param>
				</fbt>
			) : (
				<fbt desc="Date of the last diaper change, below how long ago it was">
					Changed on <fbt:param name="date">{since.at}</fbt:param>
				</fbt>
			)}
		</Signal>
	);
}

function DiapersToday() {
	const { stoolCount, urineCount } = useTodayDiaperStats();
	return (
		<div>
			<p
				aria-hidden="true"
				className={cn(
					styles.since,
					'flex flex-wrap items-baseline gap-x-2.5 leading-tight font-bold tabular-nums',
				)}
			>
				<span>💧 {urineCount}</span>
				<span>💩 {stoolCount}</span>
			</p>
			<p className="sr-only">
				<fbt desc="Screen reader summary of today's urine and stool counts">
					<fbt:param name="urine">{urineCount}</fbt:param> with urine,{' '}
					<fbt:param name="stool">{stoolCount}</fbt:param> with stool
				</fbt>
			</p>
			<p className={cn(styles.at, 'leading-snug')}>
				<fbt desc="Label for today's diaper stats">Diapers Today</fbt>
			</p>
		</div>
	);
}

function CareNavigation() {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const { locale } = useLanguage();
	const navRef = useRef<HTMLElement>(null);

	useLayoutEffect(() => {
		const nav = navRef.current;
		const main = nav?.closest('main');
		if (!nav || !main) return;

		// Sticky content below the navigation follows its reflowed height.
		const updateHeight = () =>
			main.style.setProperty(
				'--care-nav-height',
				`${nav.getBoundingClientRect().height}px`,
			);
		updateHeight();
		const observer =
			typeof ResizeObserver === 'undefined'
				? undefined
				: new ResizeObserver(updateHeight);
		observer?.observe(nav, { box: 'border-box' });
		return () => {
			observer?.disconnect();
			main.style.removeProperty('--care-nav-height');
		};
	}, []);

	const feedingParams = pathname === '/feeding' ? searchParams : undefined;
	const currentPath = feedingParams
		? careFeedingHref(getCareFeedingView(feedingParams))
		: pathname;

	return (
		<nav
			aria-label={fbs(
				'Main navigation',
				'Accessible label for the primary care navigation',
			)}
			className={cn(styles.nav, 'sticky top-0 z-30 w-full px-1')}
			data-testid="care-navigation"
			lang={locale}
			ref={navRef}
		>
			<div className={styles.links}>
				{carePages.map(({ icon, label, path }) => {
					const href =
						path === PUMPING_HREF
							? careFeedingHref('pumping', feedingParams)
							: path === '/feeding'
								? careFeedingHref('feeding', feedingParams)
								: path;
					return (
						<Link
							aria-current={currentPath === path ? 'page' : undefined}
							className={cn(
								styles.tab,
								TAB_TONES[path],
								'flex min-h-15 min-w-0 flex-col items-center justify-center gap-1 px-0.5 pt-2 pb-1.5 text-center text-xs leading-tight font-semibold',
							)}
							href={href}
							key={path}
							prefetch={path === PUMPING_HREF ? false : undefined}
						>
							<span aria-hidden="true" className="text-xl leading-none">
								{icon}
							</span>
							<span className="max-w-full hyphens-auto wrap-anywhere">
								{label()}
							</span>
						</Link>
					);
				})}
			</div>
		</nav>
	);
}

export default function CareHeader() {
	const profiles = useProfilesSnapshot();
	const [profileId, setProfileId] = useSelectedProfileId();
	const profile = profiles.find(({ id }) => id === profileId);
	const activity = useCareActivity();
	const hasActivity = activity.feedings.length > 0 || activity.pumps.length > 0;
	const recap = [
		profile?.trackFeeding && <LastFeeding key="last-feed" />,
		profile?.trackDiapers && <LastDiaper key="last-diaper" />,
		profile?.trackDiapers && !profile.trackFeeding && (
			<DiapersToday key="diapers-today" />
		),
	].filter(Boolean);

	return (
		<>
			<header
				className={cn(
					care.child,
					styles.hero,
					'w-full px-4 pt-2 pb-3 sm:rounded-b-2xl',
				)}
				style={childColor(profile?.color)}
			>
				<div className="flex items-center gap-3">
					<Link
						aria-label={fbs(
							'AdaMeter home',
							'Accessible label for the app logo home link in care layout',
						)}
						className="shrink-0 rounded-full"
						href="/"
					>
						<Image
							alt=""
							className="size-11 rounded-full"
							height={96}
							src="/icon-96x96.png"
							width={96}
						/>
					</Link>
					{profile && (!profile.optedOut || profiles.length > 1) ? (
						<ChildPicker
							onChange={setProfileId}
							profile={profile}
							profiles={profiles}
						/>
					) : (
						<p className="text-xl font-bold">AdaMeter</p>
					)}
					<Link
						aria-label={fbs('Settings', 'Label for the settings button')}
						className={cn(
							styles.heroButton,
							'ml-auto flex size-11 shrink-0 items-center justify-center rounded-full',
						)}
						data-testid="settings-button"
						href="/settings"
					>
						<Settings aria-hidden="true" className="size-5" />
					</Link>
				</div>
				{hasActivity ? (
					<CareHeaderActivity
						{...activity}
						onSelectProfile={setProfileId}
						selectedProfileId={profileId}
					>
						{recap}
					</CareHeaderActivity>
				) : (
					<div
						className="mt-3 flex min-h-13 flex-wrap justify-between gap-x-4 gap-y-2"
						data-testid="care-last-entries"
					>
						{recap}
					</div>
				)}
			</header>
			<CareNavigation />
		</>
	);
}
