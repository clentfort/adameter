'use client';

import { lazy, Suspense, useState } from 'react';
import HistoryHeader from '@/components/history-header';
import { useCareLayout } from '@/hooks/use-care-layout';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSession,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useRequireProfileFeature } from '@/hooks/use-profile-features';
import { useUpsertPumpingSession } from '@/hooks/use-pumping-sessions';
import AddEntryDialog from './components/add-entry-dialog';
import FeedingHistoryList from './components/feeding-history-list';
import FeedingTracker from './components/feeding-tracker';
import { useNextBreast } from './hooks/use-next-breast';
import { useResumableSession } from './hooks/use-resumable-session';

const CarePage = lazy(() =>
	import('./care-feeding-page').catch(() => ({
		default: LegacyOfflineFallback,
	})),
);

export default function Feedings() {
	const [preview] = useCareLayout();
	if (!preview) return <LegacyPage />;
	return (
		<Suspense fallback={null}>
			<CarePage />
		</Suspense>
	);
}

function LegacyOfflineFallback() {
	return <LegacyPage allowRedirectInPreview />;
}

function LegacyPage({
	allowRedirectInPreview = false,
}: {
	allowRedirectInPreview?: boolean;
}) {
	useRequireProfileFeature('feeding', allowRedirectInPreview);
	const [isAddEntryDialogOpen, setIsAddEntryDialogOpen] = useState(false);
	const upsertFeedingSession = useUpsertFeedingSession();
	const upsertPumpingSession = useUpsertPumpingSession();
	const nextBreast = useNextBreast();
	const resumableSession = useResumableSession();
	const latestFeedingSession = useLatestFeedingSessionRecord();
	const { from, setRange, to } = useHistoryRangeParams('/feeding');

	return (
		<>
			<div className="w-full">
				<FeedingTracker
					nextBreast={nextBreast}
					resumableSession={resumableSession}
				/>

				<div className="w-full mt-8">
					<HistoryHeader
						from={from}
						onAddEntry={() => setIsAddEntryDialogOpen(true)}
						onRangeChange={setRange}
						title={
							<fbt desc="Descedingly ordered history of events (i.e. diaper changes or feeding sessions)">
								History
							</fbt>
						}
						to={to}
					/>
					<FeedingHistoryList />
				</div>
			</div>

			{isAddEntryDialogOpen && (
				<AddEntryDialog
					defaultFeedingType={
						latestFeedingSession ? latestFeedingSession.type : 'breast'
					}
					nextBreast={nextBreast}
					onClose={() => setIsAddEntryDialogOpen(false)}
					onSaveFeeding={upsertFeedingSession}
					onSavePumping={upsertPumpingSession}
				/>
			)}
		</>
	);
}
