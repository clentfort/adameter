import type { ReactNode } from 'react';
import type { RunningFeeding } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';
import type { Breast, FeedingKind } from '../hooks/use-feeding-controls';
import { format } from 'date-fns';
import { Droplet, Milk } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import { useTimeFormat } from '@/hooks/use-time-format';
import { formatDurationShort } from '@/utils/format-duration-short';
import {
	BREASTS,
	getBreastBadge,
	useFeedingControls,
} from '../hooks/use-feeding-controls';
import BottleFinishDialog from './bottle-finish-dialog';
import FeedingForm from './feeding-form';
import PumpFinishDialog from './pump-finish-dialog';
import PumpingForm from './pumping-form';

const KIND_CLASS_NAMES: Record<
	FeedingKind,
	{
		badge: string;
		button: string;
		card: string;
		outline: string;
		text: string;
	}
> = {
	bottle: {
		badge: 'bg-bottle-dark',
		button: 'bg-bottle hover:bg-bottle-dark',
		card: 'bg-bottle/10 border border-bottle/30',
		outline: 'border-bottle text-bottle-dark dark:text-bottle-light',
		text: 'text-bottle-dark dark:text-bottle-light',
	},
	left: {
		badge: 'bg-left-breast',
		button: 'bg-left-breast hover:bg-left-breast-dark',
		card: 'bg-left-breast/10 border border-left-breast/30',
		outline:
			'border-left-breast text-left-breast-dark dark:text-left-breast-light',
		text: 'text-left-breast-dark dark:text-left-breast-light',
	},
	right: {
		badge: 'bg-right-breast',
		button: 'bg-right-breast hover:bg-right-breast-dark',
		card: 'bg-right-breast/10 border border-right-breast/30',
		outline:
			'border-right-breast text-right-breast-dark dark:text-right-breast-light',
		text: 'text-right-breast-dark dark:text-right-breast-light',
	},
};

interface FeedingTrackerProps {
	nextBreast: Breast;
	resumableSession?: FeedingSession;
}

export default function FeedingTracker({
	nextBreast,
	resumableSession,
}: FeedingTrackerProps) {
	const {
		closeDialog,
		dialog,
		endFeeding,
		endPump,
		enterPumpTimeManually,
		enterTimeManually,
		feedingInProgress,
		pumps,
		resumableKind,
		runningKind,
		startOrResume,
		startOrResumePump,
	} = useFeedingControls(resumableSession);

	const feedingView = (kind: FeedingKind, feeding: RunningFeeding) => (
		<RunningView
			activity={<RunningFeedingLabel feeding={feeding} />}
			endLabel={
				<fbt desc="Label on a button to mark the current feeding session as done">
					End Feeding
				</fbt>
			}
			kind={kind}
			onEnd={endFeeding}
			onEnterTimeManually={enterTimeManually}
			startTime={feeding.startTime}
			testId="feeding-timer"
		/>
	);

	return (
		<div className="w-full">
			<div className="grid gap-4">
				<div className="grid grid-cols-2 gap-4 items-start">
					{BREASTS.map((breast) => {
						const { pump, resumable } = pumps[breast];

						if (feedingInProgress && runningKind === breast) {
							return (
								<div key={breast}>{feedingView(breast, feedingInProgress)}</div>
							);
						}

						if (pump) {
							return (
								<RunningView
									activity={
										<span className="inline-flex items-center gap-1">
											<Droplet aria-hidden="true" className="size-4" />
											<fbt desc="Label that shows that a breast is being pumped">
												Pumping
											</fbt>
										</span>
									}
									endLabel={
										<fbt desc="Label on a button to end pumping one breast">
											End Pumping
										</fbt>
									}
									key={breast}
									kind={breast}
									onEnd={() => endPump(pump)}
									onEnterTimeManually={() => enterPumpTimeManually(pump)}
									startTime={pump.startTime}
									testId={`pump-timer-${breast}`}
								/>
							);
						}

						return (
							<div className="grid gap-2" key={breast}>
								{!feedingInProgress && (
									<TrackerButton
										badge={getBreastBadge(breast, nextBreast, resumableKind)}
										className="h-24 text-lg"
										kind={breast}
										onClick={() => startOrResume(breast)}
									/>
								)}
								<div className="relative">
									<Button
										className={`w-full h-10 bg-transparent hover:bg-transparent border-2 ${KIND_CLASS_NAMES[breast].outline}`}
										data-testid={`start-pump-${breast}`}
										onClick={() => startOrResumePump(breast)}
										variant="outline"
									>
										<Droplet aria-hidden="true" className="size-4" />
										{breast === 'left' ? (
											<fbt desc="Label on a button that starts pumping the left breast">
												Pump left
											</fbt>
										) : (
											<fbt desc="Label on a button that starts pumping the right breast">
												Pump right
											</fbt>
										)}
									</Button>
									{resumable && (
										<StatusBadge
											className={KIND_CLASS_NAMES[breast].badge}
											type="resume"
										/>
									)}
								</div>
							</div>
						);
					})}
				</div>

				{feedingInProgress && runningKind === 'bottle'
					? feedingView('bottle', feedingInProgress)
					: !feedingInProgress && (
							<TrackerButton
								badge={resumableKind === 'bottle' ? 'resume' : undefined}
								className="h-16 text-lg"
								kind="bottle"
								onClick={() => startOrResume('bottle')}
							/>
						)}
			</div>

			{dialog?.type === 'manualFeed' && (
				<FeedingForm
					feeding={dialog.session}
					onClose={closeDialog}
					onSave={dialog.save}
					title={
						<fbt desc="Title of the dialog to add a feeding entry manually">
							Add Feeding Entry
						</fbt>
					}
				/>
			)}
			{dialog?.type === 'finishBottle' && (
				<BottleFinishDialog onClose={closeDialog} sessionId={dialog.id} />
			)}
			{dialog?.type === 'manualPump' && (
				<PumpingForm
					onClose={closeDialog}
					onSave={(session) =>
						pumps[dialog.session.side].dispatch({ session, type: 'finish' })
					}
					session={dialog.session}
					title={
						<fbt desc="Title of the dialog to enter a pumping session by hand">
							Add Pumping Entry
						</fbt>
					}
				/>
			)}
			{dialog?.type === 'finishPump' && (
				<PumpFinishDialog onClose={closeDialog} sessionId={dialog.id} />
			)}
		</div>
	);
}

interface RunningViewProps {
	activity: ReactNode;
	endLabel: ReactNode;
	kind: FeedingKind;
	onEnd: () => void;
	onEnterTimeManually: () => void;
	startTime: string;
	testId: string;
}

function RunningView({
	activity,
	endLabel,
	kind,
	onEnd,
	onEnterTimeManually,
	startTime,
	testId,
}: RunningViewProps) {
	const elapsedTime = useElapsedTime(startTime);
	const [timeFormat] = useTimeFormat();
	const classNames = KIND_CLASS_NAMES[kind];

	return (
		<div
			className={`flex flex-col items-center gap-2 p-3 rounded-lg text-center ${classNames.card}`}
		>
			<p className={`font-medium ${classNames.text}`}>{activity}</p>
			<p className="text-3xl font-bold" data-testid={testId}>
				{formatDurationShort(elapsedTime)}
			</p>
			<p className="text-xs text-muted-foreground">
				<fbt desc="Label indicating the start time of the current feeding session">
					Start
				</fbt>
				: {format(startTime, timeFormat === '24h' ? 'HH:mm' : 'p')}
			</p>
			<Button
				className={`w-full h-12 text-white ${classNames.button}`}
				onClick={onEnd}
			>
				{endLabel}
			</Button>
			<Button
				className="h-auto py-1 text-xs text-muted-foreground"
				onClick={onEnterTimeManually}
				variant="link"
			>
				<fbt desc="Label on a button to mark the current feeding session as done and to enter the duration of the session by manually">
					Enter Time Manually
				</fbt>
			</Button>
		</div>
	);
}

function RunningFeedingLabel({ feeding }: { feeding: RunningFeeding }) {
	if (feeding.type === 'bottle') {
		return (
			<fbt desc="Label that shows that there is a bottle feeding in progress">
				Bottle
			</fbt>
		);
	}

	return feeding.breast === 'left' ? (
		<fbt desc="Label that shows that there is a feeding session in progress with the left breast">
			Left Breast
		</fbt>
	) : (
		<fbt desc="Label that shows that there is a feeding session in progress with the right breast">
			Right Breast
		</fbt>
	);
}

function StatusBadge({
	className,
	type,
}: {
	className: string;
	type: 'next' | 'resume';
}) {
	return (
		<Badge className={`absolute -top-2 -right-2 ${className} text-white`}>
			{type === 'next' ? (
				<fbt desc="Badge on a button that tells the user that they should use this breast for the next feeding session">
					Next
				</fbt>
			) : (
				<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
					Resume
				</fbt>
			)}
		</Badge>
	);
}

interface TrackerButtonProps {
	badge?: 'next' | 'resume';
	className: string;
	kind: FeedingKind;
	onClick: () => void;
}

function TrackerButton({
	badge,
	className,
	kind,
	onClick,
}: TrackerButtonProps) {
	const classNames = KIND_CLASS_NAMES[kind];

	return (
		<div className="relative">
			<Button
				className={`w-full text-white ${className} ${classNames.button}`}
				onClick={onClick}
				size="lg"
			>
				<TrackerButtonLabel kind={kind} />
			</Button>
			{badge && <StatusBadge className={classNames.badge} type={badge} />}
		</div>
	);
}

function TrackerButtonLabel({ kind }: { kind: FeedingKind }) {
	switch (kind) {
		case 'bottle': {
			return (
				<>
					<Milk aria-hidden="true" className="size-5" />
					<fbt desc="Label on a button that starts a bottle feeding">
						Bottle
					</fbt>
				</>
			);
		}
		case 'left': {
			return (
				<fbt desc="Label on a button that starts a feeding session with the left breast">
					Left Breast
				</fbt>
			);
		}
		case 'right': {
			return (
				<fbt desc="Label on a button that starts a feeding session with the right breast">
					Right Breast
				</fbt>
			);
		}
	}
}
