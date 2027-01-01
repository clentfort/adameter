import type { ReactNode } from 'react';
import type { FeedingSession } from '@/types/feeding';
import type { Breast, FeedingKind } from '../hooks/use-feeding-controls';
import { cn } from 'cn';
import { format } from 'date-fns';
import { Droplet } from 'lucide-react';
import { careChildName } from '@/components/care/care-dialog';
import styles from '@/components/care/care.module.css';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import { useTimeFormat } from '@/hooks/use-time-format';
import { formatDurationShort } from '@/utils/format-duration-short';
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

/** Starts, shows and ends feeds of the selected child and household pumping. */
export default function CareFeedingTracker({
	feedingEnabled,
	nextBreast,
	resumableSession,
}: {
	feedingEnabled: boolean;
	nextBreast: Breast;
	resumableSession?: FeedingSession;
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

	// A breast does one thing at a time: feed this child, feed another or pump.
	const feedableSides = BREASTS.filter((side) => !pumps[side].pump);
	const pumpableSides = feedableSides.filter((side) => side !== runningKind);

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
				className={cn(styles.action, styles[kind])}
				disabled={!!busy}
				key={kind}
				onClick={() => startOrResume(kind)}
				type="button"
			>
				{KIND_LABELS[kind]()}
				{busy}
				{hint && !busy && (
					<small>
						{hint === 'next' ? (
							<fbt desc="Badge on a button that tells the user that they should use this breast for the next feeding session">
								Next
							</fbt>
						) : (
							<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
								Resume
							</fbt>
						)}
					</small>
				)}
			</button>
		);
	};

	return (
		<section className="w-full space-y-3">
			{feedingInProgress && runningKind && (
				<Running
					endLabel={
						<fbt desc="Label on a button to mark the current feeding session as done">
							End Feeding
						</fbt>
					}
					kind={runningKind}
					label={KIND_LABELS[runningKind]()}
					onEnd={endFeeding}
					onEnterTime={enterTimeManually}
					startTime={feedingInProgress.startTime}
					testId="feeding-timer"
				/>
			)}
			{feedingEnabled && !feedingInProgress && (
				<>
					{feedableSides.length > 0 && (
						<div className="grid auto-cols-fr grid-flow-col gap-3">
							{feedableSides.map(startButton)}
						</div>
					)}
					{startButton('bottle')}
				</>
			)}
			{BREASTS.map((side) => {
				const { pump } = pumps[side];
				return (
					pump && (
						<Running
							endLabel={
								<fbt desc="Label on a button to end pumping one breast">
									End Pumping
								</fbt>
							}
							key={side}
							kind={side}
							label={
								<>
									<fbt desc="Label that shows that a breast is being pumped">
										Pumping
									</fbt>
									, {KIND_LABELS[side]()}
								</>
							}
							onEnd={() => endPump(pump)}
							onEnterTime={() => enterPumpTimeManually(pump)}
							startTime={pump.startTime}
							testId={`pump-timer-${side}`}
						/>
					)
				);
			})}
			{pumpableSides.length > 0 && (
				<div className="grid auto-cols-fr grid-flow-col gap-3">
					{pumpableSides.map((side) => (
						<button
							className={cn(styles.action, styles.quiet, styles[side])}
							data-testid={`start-pump-${side}`}
							disabled={!!siblings[side]}
							key={side}
							onClick={() => startOrResumePump(side)}
							type="button"
						>
							<span className="flex items-center gap-1.5">
								<Droplet aria-hidden="true" className="size-4 shrink-0" />
								{side === 'left' ? (
									<fbt desc="Label on a button that starts pumping the left breast">
										Pump left
									</fbt>
								) : (
									<fbt desc="Label on a button that starts pumping the right breast">
										Pump right
									</fbt>
								)}
							</span>
							{siblingHint(side)}
							{pumps[side].resumable && !siblings[side] && (
								<small>
									<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
										Resume
									</fbt>
								</small>
							)}
						</button>
					))}
				</div>
			)}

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
	const elapsedTime = useElapsedTime(startTime);
	const [timeFormat] = useTimeFormat();
	return (
		<div className={cn(styles.running, styles[kind])}>
			<p className="font-semibold">{label}</p>
			<p
				className="text-5xl leading-none font-bold tracking-tight tabular-nums"
				data-testid={testId}
			>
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
