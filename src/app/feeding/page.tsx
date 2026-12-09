'use client';

import { nanoid } from 'nanoid';
import { useState } from 'react';
import HistoryHeader from '@/components/history-header';
import {
	useLatestFeedingSessionRecord,
	useUpsertFeedingSession,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRangeParams } from '@/hooks/use-history-range';
import { useRequireProfileFeature } from '@/hooks/use-profile-features';
import FeedingForm from './components/feeding-form';
import FeedingHistoryList from './components/feeding-history-list';
import FeedingTracker from './components/feeding-tracker';
import PumpStartDialog from './components/pump-start-dialog';
import PumpingTracker from './components/pumping-tracker';
import { useNextBreast } from './hooks/use-next-breast';
import { usePumpTimer } from './hooks/use-pump-timer';
import { useResumableSession } from './hooks/use-resumable-session';

export default function Feedings() {
	useRequireProfileFeature('feeding');
	const [isAddEntryDialogOpen, setIsAddEntryDialogOpen] = useState(false);
	const [isPumpStartDialogOpen, setIsPumpStartDialogOpen] = useState(false);
	const [pumpTimer, dispatchPump] = usePumpTimer();
	const runningPump =
		pumpTimer.status === 'running' ? pumpTimer.pump : undefined;
	const upsertFeedingSession = useUpsertFeedingSession();
	const nextBreast = useNextBreast();
	const resumableSession = useResumableSession();
	const latestFeedingSession = useLatestFeedingSessionRecord();
	const { from, setRange, to } = useHistoryRangeParams('/feeding');

	return (
		<>
			<div className="w-full">
				<PumpingTracker dispatch={dispatchPump} pump={runningPump} />
				<FeedingTracker
					nextBreast={nextBreast}
					onStartPump={
						runningPump ? undefined : () => setIsPumpStartDialogOpen(true)
					}
					pumpingSide={runningPump?.side}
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

			{isPumpStartDialogOpen && (
				<PumpStartDialog
					nextBreast={nextBreast}
					onClose={() => setIsPumpStartDialogOpen(false)}
					onStart={(side) => {
						dispatchPump({
							pump: {
								sessionId: nanoid(),
								side,
								startTime: new Date().toISOString(),
							},
							type: 'start',
						});
						setIsPumpStartDialogOpen(false);
					}}
				/>
			)}

			{isAddEntryDialogOpen && (
				<FeedingForm
					defaultType={
						latestFeedingSession ? latestFeedingSession.type : 'breast'
					}
					onClose={() => setIsAddEntryDialogOpen(false)}
					onSave={(change) => {
						upsertFeedingSession(change);
						setIsAddEntryDialogOpen(false);
					}}
					title={
						<fbt desc="Title of the dialog to manually add a previous feeding session">
							Add Feeding Entry
						</fbt>
					}
				/>
			)}
		</>
	);
}
