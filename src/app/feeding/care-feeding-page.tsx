import { useState } from 'react';
import { careChildName } from '@/components/care/care-dialog';
import {
	CareHistoryHeader,
	CareUnavailable,
} from '@/components/care/care-sections';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile, useProfilesSnapshot } from '@/hooks/use-profile';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import { CareAddEntry, CarePumpingForm } from './components/care-feeding-forms';
import CareFeedingHistory from './components/care-feeding-history';
import CareFeedingTracker from './components/care-feeding-tracker';
import { useNextBreast } from './hooks/use-next-breast';
import { useResumableSession } from './hooks/use-resumable-session';

export default function CareFeedingPage() {
	const [child] = useProfile();
	const profiles = useProfilesSnapshot();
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
		<div className="w-full space-y-7">
			<div className="space-y-3">
				{!enabled && (
					<CareUnavailable
						description={
							child ? (
								<fbt desc="Notice on the feeding page when the browsed child does not track feeds">
									Feeding tracking is off for{' '}
									<fbt:param name="child">{careChildName(child)}</fbt:param>.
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
				<CareFeedingTracker
					feedingEnabled={enabled}
					nextBreast={nextBreast}
					resumableSession={resumableSession}
				/>
			</div>
			<section className="space-y-1">
				<CareHistoryHeader
					from={from}
					onAdd={() => (enabled ? setDraftId(child.id) : setAddingPump(true))}
					setRange={setRange}
					title={
						enabled ? (
							<fbt desc="Descedingly ordered history of events (i.e. diaper changes or feeding sessions)">
								History
							</fbt>
						) : (
							<fbt desc="Heading above the household’s pumping sessions when feeding is off">
								Pumping history
							</fbt>
						)
					}
					to={to}
				/>
				<CareFeedingHistory showFeeds={enabled} />
			</section>
			{draftId && (
				<CareAddEntry
					defaultFeedingType={latestFeeding?.type ?? 'breast'}
					draft={{ feature: 'trackFeeding', id: draftId, onChange: setDraftId }}
					nextBreast={nextBreast}
					onClose={() => setDraftId(undefined)}
					onSaveFeeding={(session) => upsertFeeding(session, draftId)}
					onSavePumping={upsertPumping}
				/>
			)}
			{addingPump && (
				<CarePumpingForm
					defaultSide={nextBreast}
					onClose={() => setAddingPump(false)}
					onSave={upsertPumping}
				/>
			)}
		</div>
	);
}
