import type { Profile } from '@/types/profile';
import { cn } from 'cn';
import { fbs } from 'fbtee';
import { useId, useState } from 'react';
import { careChildName } from '@/components/care/care-dialog';
import { CareHistoryHeader } from '@/components/care/care-sections';
import styles from '@/components/care/care.module.css';
import { childColor } from '@/components/care/child-color';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile, useProfilesSnapshot } from '@/hooks/use-profile';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import {
	CareFeedingForm,
	CarePumpingForm,
} from './components/care-feeding-forms';
import {
	CareFeedingHistory,
	CarePumpingHistory,
} from './components/care-feeding-history';
import CareFeedingTracker from './components/care-feeding-tracker';
import { useNextBreast } from './hooks/use-next-breast';
import { useResumableSession } from './hooks/use-resumable-session';

export default function CareFeedingPage() {
	const [child] = useProfile();
	const [draftId, setDraftId] = useState<string>();
	const [addingPump, setAddingPump] = useState(false);
	const nextBreast = useNextBreast();
	const resumableSession = useResumableSession();
	const latestFeeding = useLatestFeedingSessionRecord(draftId ?? null);
	const upsertFeeding = useUpsertFeedingSessionForProfile();
	const upsertPumping = useUpsertPumpingSession();
	const { from, setRange, to } = useHistoryRangeParams('/feeding');
	const enabled = child?.trackFeeding === true;

	return (
		<>
			<Tabs className="w-full min-w-0 gap-4" defaultValue="feeding">
				<TabsList
					aria-label={String(
						fbs(
							'Feeding and pumping',
							'Accessible label for the tabs within the feeding and pumping page',
						),
					)}
					className="w-full rounded-xl bg-(--care-surface) group-data-horizontal/tabs:h-auto"
				>
					<TabsTrigger
						className="h-auto min-h-11 min-w-0 rounded-lg wrap-anywhere whitespace-normal"
						value="feeding"
					>
						<fbt desc="Tab for feeding timers and the selected child's feeding history">
							Feeding
						</fbt>
					</TabsTrigger>
					<TabsTrigger
						className="h-auto min-h-11 min-w-0 rounded-lg wrap-anywhere whitespace-normal"
						value="pumping"
					>
						<fbt desc="Tab for the household's pumping timers and history">
							Pumping
						</fbt>
					</TabsTrigger>
				</TabsList>
				<TabsContent
					className="min-w-0 space-y-7 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
					value="feeding"
				>
					<div className="space-y-3">
						{!enabled && <FeedingUnavailable child={child} />}
						<CareFeedingTracker
							canStartFeeding={enabled}
							nextBreast={nextBreast}
							resumableSession={resumableSession}
						/>
					</div>
					<CareFeedingHistory enabled={enabled}>
						{enabled && (
							<CareHistoryHeader
								from={from}
								onAdd={() => setDraftId(child.id)}
								setRange={setRange}
								title={
									<fbt desc="Descedingly ordered history of events (i.e. diaper changes or feeding sessions)">
										History
									</fbt>
								}
								to={to}
							/>
						)}
					</CareFeedingHistory>
				</TabsContent>
				<TabsContent
					className="min-w-0 space-y-7 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
					value="pumping"
				>
					<CareFeedingTracker
						canStartFeeding={false}
						nextBreast={nextBreast}
						resumableSession={resumableSession}
					/>
					<section className="space-y-1">
						<CareHistoryHeader
							from={from}
							onAdd={() => setAddingPump(true)}
							setRange={setRange}
							title={
								<fbt desc="Heading above the pumping sessions shared by the household, independent of the selected child">
									Household pumping history
								</fbt>
							}
							to={to}
						/>
						<CarePumpingHistory />
					</section>
				</TabsContent>
			</Tabs>
			{draftId && (
				<CareFeedingForm
					defaultType={latestFeeding?.type ?? 'breast'}
					draft={{ feature: 'trackFeeding', id: draftId, onChange: setDraftId }}
					onClose={() => setDraftId(undefined)}
					onSave={(session) => upsertFeeding(session, draftId)}
				/>
			)}
			{addingPump && (
				<CarePumpingForm
					onClose={() => setAddingPump(false)}
					onSave={upsertPumping}
				/>
			)}
		</>
	);
}

function FeedingUnavailable({ child }: { child: Profile | null }) {
	const titleId = useId();
	const profiles = useProfilesSnapshot();
	const [, selectProfile] = useSelectedProfileId();
	const eligible = profiles.filter((profile) => profile.trackFeeding);

	return (
		<section
			aria-labelledby={titleId}
			className={cn(styles.surface, 'space-y-3 p-4')}
		>
			<h2 className="text-base leading-snug font-medium" id={titleId}>
				{child ? (
					<fbt desc="Notice on the feeding page when the browsed child does not track feeds">
						Feeding tracking is off for{' '}
						<fbt:param name="child">{careChildName(child)}</fbt:param>.
					</fbt>
				) : (
					<fbt desc="Notice when there is no child profile to track feeding for">
						No child selected for feeding tracking.
					</fbt>
				)}
			</h2>
			{eligible.length > 0 ? (
				eligible.map((profile) => (
					<button
						className={cn(
							styles.child,
							'min-h-12 w-full rounded-xl px-4 py-2 font-semibold wrap-anywhere',
						)}
						key={profile.id}
						onClick={(event) => {
							// This switch button disappears when the new child is selected.
							const panel =
								event.currentTarget.closest<HTMLElement>('[role="tabpanel"]');
							selectProfile(profile.id);
							panel?.focus();
						}}
						style={childColor(profile.color)}
						type="button"
					>
						<fbt desc="Button to switch the browsed child to a profile that tracks feeding">
							Switch to{' '}
							<fbt:param name="child">{careChildName(profile)}</fbt:param>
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
