import { useState } from 'react';
import { careChildName } from '@/app/diaper/components/care-draft-child';
import {
	CareHistoryHeader,
	CareUnavailable,
} from '@/app/diaper/components/care-route-sections';
import { Button } from '@/components/ui/button';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile, useProfilesSnapshot } from '@/hooks/use-profile';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import AddEntryDialog from './components/add-entry-dialog';
import FeedingHistoryList from './components/feeding-history-list';
import FeedingTracker from './components/feeding-tracker';
import PumpingForm from './components/pumping-form';
import { useNextBreast } from './hooks/use-next-breast';
import { useResumableSession } from './hooks/use-resumable-session';

export default function CareFeedingPage() {
	const [browsedChild] = useProfile();
	const profiles = useProfilesSnapshot();
	const [draftId, setDraftId] = useState<string>();
	const [addPump, setAddPump] = useState(false);
	const nextBreast = useNextBreast();
	const resumableSession = useResumableSession();
	const latestFeeding = useLatestFeedingSessionRecord(draftId ?? null);
	const upsertFeeding = useUpsertFeedingSessionForProfile();
	const upsertPumping = useUpsertPumpingSession();
	const { from, setRange, to } = useHistoryRangeParams('/feeding');
	const enabled = browsedChild?.trackFeeding === true;

	return (
		<div className="w-full space-y-6">
			{enabled ? (
				<h2 className="text-base font-medium">
					<fbt desc="Heading above feeding controls naming the browsed child">
						Feeding for{' '}
						<fbt:param name="child">{careChildName(browsedChild)}</fbt:param>
					</fbt>
				</h2>
			) : (
				<CareUnavailable
					description={
						browsedChild ? (
							<fbt desc="Notice on the feeding page when the browsed child does not track feeds">
								Feeding tracking is off for{' '}
								<fbt:param name="child">
									{careChildName(browsedChild)}
								</fbt:param>.
							</fbt>
						) : (
							<fbt desc="Notice when there is no child profile to track feeding for">
								No child selected for feeding tracking.
							</fbt>
						)
					}
					feature="trackFeeding"
					onAdd={setDraftId}
					profiles={profiles}
				/>
			)}
			<FeedingTracker
				feedingEnabled={enabled}
				flat
				nextBreast={nextBreast}
				resumableSession={resumableSession}
			/>
			<section>
				{enabled ? (
					<CareHistoryHeader
						child={browsedChild}
						from={from}
						onAdd={() => setDraftId(browsedChild.id)}
						setRange={setRange}
						to={to}
					/>
				) : (
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-base font-medium">
							<fbt desc="Heading above the household’s pumping sessions when feeding is off">
								Pumping history
							</fbt>
						</h2>
						<Button
							className="min-h-11"
							onClick={() => setAddPump(true)}
							variant="outline"
						>
							<fbt desc="Action to record a past household pumping session">
								Add Pumping Entry
							</fbt>
						</Button>
					</div>
				)}
				<FeedingHistoryList flat showFeeds={enabled} />
			</section>
			{draftId && (
				<AddEntryDialog
					defaultFeedingType={latestFeeding?.type ?? 'breast'}
					draft={{ feature: 'trackFeeding', id: draftId, onChange: setDraftId }}
					nextBreast={nextBreast}
					onClose={() => setDraftId(undefined)}
					onSaveFeeding={(session) => upsertFeeding(session, draftId)}
					onSavePumping={upsertPumping}
				/>
			)}
			{addPump && (
				<PumpingForm
					defaultSide={nextBreast}
					onClose={() => setAddPump(false)}
					onSave={upsertPumping}
					preview
					title={
						<fbt desc="Title of the dialog to add a past pumping session">
							Add Pumping Entry
						</fbt>
					}
				/>
			)}
		</div>
	);
}
