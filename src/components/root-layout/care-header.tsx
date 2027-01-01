'use client';

import type { ReactNode } from 'react';
import type { Profile } from '@/types/profile';
import { formatDistanceToNow } from 'date-fns';
import { fbs } from 'fbtee';
import { ChevronDown, Settings } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLanguage } from '@/contexts/i18n-context';
import { useLatestDiaperChangeRecord } from '@/hooks/use-diaper-changes';
import { useLatestFeedingSessionRecord } from '@/hooks/use-feeding-sessions';
import { useProfilesSnapshot } from '@/hooks/use-profile';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { useTimeFormat } from '@/hooks/use-time-format';
import styles from './care-header.module.css';
import { pages } from './navigation-pages';

function ChildDot({ color }: { color?: string }) {
	return (
		<span
			aria-hidden="true"
			className={`size-3 shrink-0 rounded-full border border-foreground/30 ${color || 'bg-muted-foreground'}`}
		/>
	);
}

function ChildPicker({
	onChange,
	profile,
	profiles,
}: {
	onChange: (id: string) => void;
	profile: Profile;
	profiles: Profile[];
}) {
	const name = (
		<>
			<ChildDot color={profile.color} />
			<span className="min-w-0 wrap-anywhere text-start text-base font-semibold leading-tight sm:text-lg">
				{profile.name ||
					fbs('Child', 'Fallback name in the navigation child picker')}
			</span>
		</>
	);

	if (profiles.length < 2) {
		return <div className="flex min-w-0 items-center gap-2">{name}</div>;
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-md py-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2">
				{name}
				<ChevronDown aria-hidden="true" className="size-4 shrink-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-max max-w-[min(18rem,90vw)]">
				<DropdownMenuRadioGroup onValueChange={onChange} value={profile.id}>
					{profiles.map((child) => (
						<DropdownMenuRadioItem
							className="min-h-11 gap-2 pl-3 text-base"
							key={child.id}
							value={child.id}
						>
							<ChildDot color={child.color} />
							<span className="flex-1 wrap-anywhere">
								{child.name ||
									fbs('Child', 'Fallback name in the navigation child picker')}
							</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function LastEntry({
	children,
	timestamp,
}: {
	children: ReactNode;
	timestamp?: string;
}) {
	const { locale } = useLanguage();
	const [timeFormat] = useTimeFormat();
	const [, setMinute] = useState(0);
	useEffect(() => {
		if (!timestamp) return;
		const timer = window.setInterval(
			() => setMinute((minute) => minute + 1),
			30_000,
		);
		return () => window.clearInterval(timer);
	}, [timestamp]);

	const time = timestamp ? Date.parse(timestamp) : Number.NaN;

	return (
		<div className="min-w-0">
			<dt className="text-sm text-muted-foreground">{children}</dt>
			<dd className="mt-0.5 text-base font-semibold leading-tight">
				{Number.isFinite(time) ? (
					<time
						dateTime={timestamp}
						title={new Intl.DateTimeFormat(locale, {
							dateStyle: 'medium',
							hour12: timeFormat === '12h',
							timeStyle: 'short',
						}).format(time)}
					>
						{formatDistanceToNow(time, { addSuffix: true })}
					</time>
				) : (
					<fbt desc="Placeholder value indicating that no data has been recorded">
						No data yet
					</fbt>
				)}
			</dd>
		</div>
	);
}

function LastFeeding() {
	const latest = useLatestFeedingSessionRecord();
	return (
		<LastEntry timestamp={latest?.endTime}>
			<fbt desc="Short label indicating when a feeding was last recorded">
				Last Feeding
			</fbt>
		</LastEntry>
	);
}

function LastDiaper() {
	const latest = useLatestDiaperChangeRecord();
	return (
		<LastEntry timestamp={latest?.timestamp}>
			<fbt desc="Short label indicating when a diaper was last changed">
				Last Diaper Change
			</fbt>
		</LastEntry>
	);
}

export default function CareHeader() {
	const pathname = usePathname();
	const { locale } = useLanguage();
	const profiles = useProfilesSnapshot();
	const [profileId, setProfileId] = useSelectedProfileId();
	const profile = profiles.find(({ id }) => id === profileId);
	const isCarePage = pathname === '/feeding' || pathname === '/diaper';

	return (
		<>
			<header className="flex min-h-16 w-full items-center gap-2 px-4 py-2">
				<Link
					aria-label={fbs(
						'AdaMeter home',
						'Accessible label for the app logo home link in care layout',
					)}
					className="flex size-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-2"
					href="/"
				>
					<Image
						alt=""
						className="size-9 rounded-full"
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
					<span className="font-semibold">AdaMeter</span>
				)}
				<Link
					aria-label={fbs('Settings', 'Label for the settings button')}
					className="ml-auto flex size-[44px] shrink-0 items-center justify-center rounded-md hover:bg-muted focus-visible:outline-2"
					data-testid="settings-button"
					href="/settings"
				>
					<Settings aria-hidden="true" className="size-5" />
				</Link>
			</header>
			<nav
				aria-label={fbs(
					'Main navigation',
					'Accessible label for the primary care navigation',
				)}
				className="sticky top-0 z-30 grid w-full grid-cols-5 border-b bg-background px-2"
				data-testid="care-navigation"
				lang={locale}
			>
				{pages.map(({ icon, label, path }) => (
					<Link
						aria-current={pathname === path ? 'page' : undefined}
						className={`${styles.tab} flex min-h-12 flex-col items-center justify-center gap-0.5 border-b-2 border-transparent py-1.5 text-center text-xs leading-tight hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2`}
						href={path}
						key={path}
					>
						<span aria-hidden="true" className="text-base leading-none">
							{icon}
						</span>
						<span className="min-w-0 hyphens-auto wrap-anywhere">
							{path === '/feeding' ? (
								<fbt desc="Preview navigation label for tracking breast and bottle feeds">
									Feeding
								</fbt>
							) : path === '/statistics' ? (
								<fbt desc="Short preview navigation label for the child statistics overview">
									Statistics
								</fbt>
							) : (
								label()
							)}
						</span>
					</Link>
				))}
			</nav>
			{isCarePage && (profile?.trackFeeding || profile?.trackDiapers) && (
				<dl
					className={`mx-4 grid w-[calc(100%-2rem)] gap-3 border-b py-3 ${profile.trackFeeding && profile.trackDiapers ? 'grid-cols-2' : 'grid-cols-1'}`}
					data-testid="care-last-entries"
				>
					{profile.trackFeeding && <LastFeeding />}
					{profile.trackDiapers && <LastDiaper />}
				</dl>
			)}
		</>
	);
}
