import type { CareFeedingView } from './care-feeding-view';
import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { CareHistoryHeader } from '@/components/care/care-sections';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useProfile } from '@/hooks/use-profile';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import { getCareFeedingView } from './care-feeding-view';
import {
	CareFeedingForm,
	CarePumpingForm,
} from './components/care-feeding-forms';
import {
	CareFeedingHistory,
	CarePumpingHistory,
} from './components/care-feeding-history';
import CareFeedingTracker from './components/care-feeding-tracker';
import FeedingOverview from './components/feeding-overview';
import { useNextBreast } from './hooks/use-next-breast';
import { useResumableSession } from './hooks/use-resumable-session';

export default function CareFeedingPage() {
	const view = getCareFeedingView(useSearchParams());
	// Close local drafts on view changes; the timers themselves stay in TinyBase.
	return <CareFeedingViewContent key={view} view={view} />;
}

function CareFeedingViewContent({ view }: { view: CareFeedingView }) {
	const contentRef = useRef<HTMLDivElement>(null);
	const isPumping = view === 'pumping';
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
		<div
			className="w-full min-w-0 space-y-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
			ref={contentRef}
			tabIndex={-1}
		>
			<div className="space-y-3">
				<CareFeedingTracker
					canStartFeeding={!isPumping && enabled}
					nextBreast={nextBreast}
					resumableSession={resumableSession}
					view={view}
				/>
				{!isPumping && !enabled && (
					<FeedingOverview onSwitch={() => contentRef.current?.focus()} />
				)}
			</div>
			{isPumping ? (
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
			) : (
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
			)}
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
		</div>
	);
}
