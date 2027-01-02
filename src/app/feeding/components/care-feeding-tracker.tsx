import type { ReactNode } from 'react';
import type { FeedingSession } from '@/types/feeding';
import type { CareFeedingView } from '../care-feeding-view';
import type { Breast, FeedingKind } from '../hooks/use-feeding-controls';
import { cn } from 'cn';
import { format } from 'date-fns';
import { Droplet } from 'lucide-react';
import { useId } from 'react';
import { careChildName } from '@/components/care/care-dialog';
import styles from '@/components/care/care.module.css';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import { useTimeFormat } from '@/hooks/use-time-format';
import { formatDurationShort } from '@/utils/format-duration-short';
import layout from '../care-feeding.module.css';
import {
	BREASTS,
	getBreastBadge,
	useFeedingControls,
} from '../hooks/use-feeding-controls';
import { useNursingSiblings } from '../hooks/use-nursing-siblings';
import {
	CareBottleFinish,
	CareFeedingForm,
	CarePumpingForm,
} from './care-feeding-forms';
import PumpFinishDialog from './pump-finish-dialog';

const KIND_LABELS: Record<FeedingKind, () => ReactNode> = {
	bottle: () => (
		<fbt desc="Label on a button that starts a bottle feeding">Bottle</fbt>
	),
	left: () => (
		<fbt desc="Label on a button that starts a feeding session with the left breast">
			Left Breast
		</fbt>
	),
	right: () => (
		<fbt desc="Label on a button that starts a feeding session with the right breast">
			Right Breast
		</fbt>
	),
};

function PumpSideLabel({ side }: { side: Breast }) {
	return side === 'left' ? (
		<fbt desc="Label on a button that starts pumping the left breast">
			Pump left
		</fbt>
	) : (
		<fbt desc="Label on a button that starts pumping the right breast">
			Pump right
		</fbt>
	);
}

/** Starts, shows and ends feeds of the selected child and household pumping. */
export default function CareFeedingTracker({
	canStartFeeding,
	nextBreast,
	resumableSession,
	view,
}: {
	canStartFeeding: boolean;
	nextBreast: Breast;
	resumableSession?: FeedingSession;
	view: CareFeedingView;
}) {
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
	const siblings = useNursingSiblings();

	const siblingHint = (side: Breast) => {
		const sibling = siblings[side];
		return (
			sibling && (
				<small>
					<fbt desc="Why a breast can't be used right now: another child is drinking from it">
						<fbt:param name="child">{careChildName(sibling)}</fbt:param> is
						feeding
					</fbt>
				</small>
			)
		);
	};

	const startButton = (kind: FeedingKind) => {
		const busy = kind === 'bottle' ? undefined : siblingHint(kind);
		const hint =
			kind === 'bottle'
				? resumableKind === 'bottle'
					? 'resume'
					: undefined
				: getBreastBadge(kind, nextBreast, resumableKind);
		return (
			<button
				className={cn(styles.action, styles[kind], 'relative')}
				disabled={!!busy}
				key={kind}
				onClick={() => startOrResume(kind)}
				type="button"
			>
				<span>{KIND_LABELS[kind]()}</span>
				{busy}
				{hint === 'next' && !busy && (
					<span className={layout.nextBadge}>
						<fbt desc="Badge on a button that tells the user that they should use this breast for the next feeding session">
							Next
						</fbt>
					</span>
				)}
				{hint === 'resume' && !busy && (
					<small>
						<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
							Resume
						</fbt>
					</small>
				)}
			</button>
		);
	};

	const renderRunningFeed = () =>
		feedingInProgress &&
		runningKind && (
			<Running
				endLabel={
					runningKind === 'bottle' ? (
						<fbt desc="Button to stop the running bottle feeding timer">
							End bottle
						</fbt>
					) : (
						<fbt desc="Label on a button to mark the current feeding session as done">
							End Feeding
						</fbt>
					)
				}
				kind={runningKind}
				label={KIND_LABELS[runningKind]()}
				onEnd={endFeeding}
				onEnterTime={enterTimeManually}
				startTime={feedingInProgress.startTime}
				testId="feeding-timer"
			/>
		);

	const canStart = canStartFeeding && !feedingInProgress;
	// Use the Pumping destination while idle; keep concurrent actions at hand
	// once there is a timer to manage here.
	const showPumpStarts =
		view === 'pumping' ||
		!!(feedingInProgress || pumps.left.pump || pumps.right.pump);
	const showSides = canStart || showPumpStarts;
	if (!showSides && !dialog) return null;

	return (
		<section className={cn(layout.tracker, 'w-full space-y-3')}>
			{showSides && (
				<div className={layout.breasts}>
					{BREASTS.map((side) => {
						// Keep the column for the side fixed and don't offer a new action
						// that conflicts with a running feed or pump on it.
						const { pump, resumable } = pumps[side];
						return (
							<div className={layout.side} key={side}>
								{runningKind === side && renderRunningFeed()}
								{pump && (
									<Running
										endLabel={
											<fbt desc="Label on a button to end pumping one breast">
												End Pumping
											</fbt>
										}
										kind={side}
										label={<PumpSideLabel side={side} />}
										onEnd={() => endPump(pump)}
										onEnterTime={() => enterPumpTimeManually(pump)}
										startTime={pump.startTime}
										testId={`pump-timer-${side}`}
									/>
								)}
								{canStart && !pump && startButton(side)}
								{showPumpStarts && !pump && runningKind !== side && (
									<button
										className={cn(styles.action, styles.quiet, styles[side])}
										data-testid={`start-pump-${side}`}
										disabled={!!siblings[side]}
										onClick={() => startOrResumePump(side)}
										type="button"
									>
										<span className="flex min-w-0 flex-wrap items-center justify-center gap-1.5">
											<Droplet aria-hidden="true" className="size-4 shrink-0" />
											<PumpSideLabel side={side} />
										</span>
										{siblingHint(side)}
										{resumable && !siblings[side] && (
											<small>
												<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
													Resume
												</fbt>
											</small>
										)}
									</button>
								)}
							</div>
						);
					})}
				</div>
			)}
			{runningKind === 'bottle' && renderRunningFeed()}
			{canStart && startButton('bottle')}

			{dialog?.type === 'manualFeed' && (
				<CareFeedingForm
					draft={{ feature: 'trackFeeding', id: dialog.owner ?? '' }}
					feeding={dialog.session}
					onClose={closeDialog}
					onSave={dialog.save}
				/>
			)}
			{dialog?.type === 'finishBottle' && dialog.owner && (
				<CareBottleFinish
					onClose={closeDialog}
					owner={dialog.owner}
					sessionId={dialog.id}
				/>
			)}
			{dialog?.type === 'manualPump' && (
				<CarePumpingForm
					onClose={closeDialog}
					onSave={(session) =>
						pumps[dialog.session.side].dispatch({ session, type: 'finish' })
					}
					session={dialog.session}
				/>
			)}
			{dialog?.type === 'finishPump' && (
				<PumpFinishDialog onClose={closeDialog} sessionId={dialog.id} />
			)}
		</section>
	);
}

function Running({
	endLabel,
	kind,
	label,
	onEnd,
	onEnterTime,
	startTime,
	testId,
}: {
	endLabel: ReactNode;
	kind: FeedingKind;
	label: ReactNode;
	onEnd: () => void;
	onEnterTime: () => void;
	startTime: string;
	testId: string;
}) {
	const labelId = useId();
	const elapsedTime = useElapsedTime(startTime);
	const [timeFormat] = useTimeFormat();
	return (
		<div
			aria-labelledby={labelId}
			className={cn(styles.running, styles[kind], layout.running)}
			role="group"
		>
			<p className="font-semibold" id={labelId}>
				{label}
			</p>
			<p className={layout.elapsed} data-testid={testId}>
				{formatDurationShort(elapsedTime)}
			</p>
			<p className="text-sm text-muted-foreground">
				<fbt desc="Label indicating the start time of the current feeding session">
					Start
				</fbt>
				: {format(startTime, timeFormat === '24h' ? 'HH:mm' : 'p')}
			</p>
			<button
				className={cn(styles.action, styles[kind], 'mt-1')}
				onClick={onEnd}
				type="button"
			>
				{endLabel}
			</button>
			<button
				className="min-h-11 text-sm font-medium underline underline-offset-4"
				onClick={onEnterTime}
				type="button"
			>
				<fbt desc="Label on a button to mark the current feeding session as done and to enter the duration of the session by manually">
					Enter Time Manually
				</fbt>
			</button>
		</div>
	);
}
