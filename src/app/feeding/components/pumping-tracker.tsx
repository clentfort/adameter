import type { RunningPump } from '@/types/active-session';
import type { PumpingSession } from '@/types/pumping';
import type { PumpTimerEvent } from '../state/pump-timer';
import { format } from 'date-fns';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import { useTimeFormat } from '@/hooks/use-time-format';
import { formatDurationShort } from '@/utils/format-duration-short';
import { toPumpingSession } from '../state/pump-timer';
import PumpFinishDialog from './pump-finish-dialog';
import PumpingForm from './pumping-form';
import PumpingSideLabel from './pumping-side-label';

interface PumpingTrackerProps {
	dispatch: (event: PumpTimerEvent) => void;
	pump: RunningPump | undefined;
}

/**
 * Shows the running pump timer and the dialogs to finish it.
 */
export default function PumpingTracker({
	dispatch,
	pump,
}: PumpingTrackerProps) {
	const [manualSession, setManualSession] = useState<PumpingSession | null>(
		null,
	);
	const [finishingSessionId, setFinishingSessionId] = useState<string | null>(
		null,
	);

	const endPumping = () => {
		if (!pump) return;

		dispatch({ endTime: new Date().toISOString(), type: 'stop' });
		setFinishingSessionId(pump.sessionId);
	};

	return (
		<>
			{pump && (
				<RunningPumpView
					onEnd={endPumping}
					onEnterTimeManually={() =>
						setManualSession(toPumpingSession(pump, new Date().toISOString()))
					}
					pump={pump}
				/>
			)}
			{manualSession && (
				<PumpingForm
					onClose={() => setManualSession(null)}
					onSave={(session) => dispatch({ session, type: 'finish' })}
					session={manualSession}
					title={
						<fbt desc="Title of the dialog to enter a pumping session by hand">
							Add Pumping Entry
						</fbt>
					}
				/>
			)}
			{finishingSessionId && (
				<PumpFinishDialog
					onClose={() => setFinishingSessionId(null)}
					sessionId={finishingSessionId}
				/>
			)}
		</>
	);
}

function RunningPumpView({
	onEnd,
	onEnterTimeManually,
	pump,
}: {
	onEnd: () => void;
	onEnterTimeManually: () => void;
	pump: RunningPump;
}) {
	const elapsedTime = useElapsedTime(pump.startTime);
	const [timeFormat] = useTimeFormat();

	return (
		<div className="flex flex-col items-center gap-4 mb-6">
			<div className="p-3 rounded-lg w-full text-center bg-pump/10 border border-pump/30">
				<p className="text-lg font-medium text-pump-dark dark:text-pump-light">
					<fbt desc="Label that shows that pumping is in progress, followed by the side">
						Pumping
					</fbt>{' '}
					· <PumpingSideLabel side={pump.side} />
				</p>
				<p className="text-3xl font-bold mt-2" data-testid="pump-timer">
					{formatDurationShort(elapsedTime)}
				</p>
				<p className="text-xs text-muted-foreground mt-1">
					<fbt desc="Label indicating when the current pumping session started">
						Start
					</fbt>
					: {format(pump.startTime, timeFormat === '24h' ? 'HH:mm' : 'p')}
				</p>
			</div>

			<div className="grid grid-cols-2 gap-4 w-full">
				<Button
					className="h-16 text-white bg-pump hover:bg-pump-dark"
					onClick={onEnd}
					size="lg"
				>
					<fbt desc="Label on a button to end the current pumping session">
						End Pumping
					</fbt>
				</Button>
				<Button
					className="h-16"
					onClick={onEnterTimeManually}
					size="lg"
					variant="outline"
				>
					<fbt desc="Label on a button to end the current pumping session and enter its duration by hand">
						Enter Time Manually
					</fbt>
				</Button>
			</div>
		</div>
	);
}
