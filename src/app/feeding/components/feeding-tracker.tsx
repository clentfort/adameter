import type { ReactNode } from 'react';
import type { RunningFeeding, RunningPump } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { format } from 'date-fns';
import { Droplet, Milk } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useState } from 'react';
import { useStore } from 'tinybase/ui-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useElapsedTime } from '@/hooks/use-elapsed-time';
import {
	useFeedingSession,
	useLastBottleContents,
} from '@/hooks/use-feeding-sessions';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { useTimeFormat } from '@/hooks/use-time-format';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { formatDurationShort } from '@/utils/format-duration-short';
import { useFeedingTimer } from '../hooks/use-feeding-timer';
import { usePumpTimer } from '../hooks/use-pump-timer';
import { useResumablePump } from '../hooks/use-resumable-session';
import { toFeedingSession } from '../state/feeding-timer';
import { toPumpingSession } from '../state/pump-timer';
import BottleFinishDialog from './bottle-finish-dialog';
import FeedingForm from './feeding-form';
import PumpFinishDialog from './pump-finish-dialog';
import PumpingForm from './pumping-form';

type Breast = 'left' | 'right';
type FeedingKind = 'bottle' | Breast;

const BREASTS: readonly Breast[] = ['left', 'right'];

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

function getKind(feeding: FeedingSession | RunningFeeding): FeedingKind {
	return feeding.type === 'bottle' ? 'bottle' : feeding.breast;
}

function getBreastBadge(
	breast: Breast,
	nextBreast: Breast,
	resumableKind: FeedingKind | undefined,
): 'next' | 'resume' | undefined {
	if (resumableKind === breast) return 'resume';
	// A breastfeed that can be resumed replaces the hint for the next breast.
	if (resumableKind === 'left' || resumableKind === 'right') return undefined;
	return nextBreast === breast ? 'next' : undefined;
}

type TrackerDialog =
	| {
			owner?: string;
			save: (session: FeedingSession) => void | boolean;
			session: FeedingSession;
			type: 'manualFeed';
	  }
	| { session: PumpingSession; type: 'manualPump' }
	| { id: string; owner?: string; type: 'finishBottle' }
	| { id: string; type: 'finishPump' };

function usePump(side: PumpingSide) {
	const [state, dispatch] = usePumpTimer(side);
	const resumable = useResumablePump(side);
	return {
		dispatch,
		pump: state.status === 'running' ? state.pump : undefined,
		resumable,
	};
}

function newTimer() {
	return { sessionId: nanoid(), startTime: new Date().toISOString() };
}

interface FeedingTrackerProps {
	feedingEnabled?: boolean;
	flat?: boolean;
	nextBreast: Breast;
	resumableSession?: FeedingSession;
}

export default function FeedingTracker({
	feedingEnabled = true,
	flat = false,
	nextBreast,
	resumableSession,
}: FeedingTrackerProps) {
	const [owner] = useSelectedProfileId();
	const store = useStore();
	const [dialog, setDialog] = useState<TrackerDialog | null>(null);
	const closeDialog = () => setDialog(null);
	const [timer, dispatch] = useFeedingTimer();
	const pumps = { left: usePump('left'), right: usePump('right') };
	const feedingInProgress =
		timer.status === 'running' ? timer.feeding : undefined;
	const runningKind = feedingInProgress
		? getKind(feedingInProgress)
		: undefined;
	const savedSession = useFeedingSession(
		feedingInProgress ? feedingInProgress.sessionId : undefined,
	);
	const lastBottleContents = useLastBottleContents();

	const resumableKind = resumableSession
		? getKind(resumableSession)
		: undefined;

	const startOrResume = (kind: FeedingKind) => {
		if (resumableSession && resumableKind === kind) {
			dispatch({ session: resumableSession, type: 'resume' });
			return;
		}

		const base = newTimer();
		dispatch({
			feeding:
				kind === 'bottle'
					? { ...base, contents: lastBottleContents, type: 'bottle' }
					: { ...base, breast: kind, type: 'breast' },
			type: 'start',
		});
	};

	const endFeeding = () => {
		if (!feedingInProgress) return;

		dispatch({ endTime: new Date().toISOString(), type: 'stop' });
		if (feedingInProgress.type === 'bottle') {
			setDialog({
				id: feedingInProgress.sessionId,
				owner,
				type: 'finishBottle',
			});
		}
	};

	const enterTimeManually = () => {
		if (!feedingInProgress) return;

		// A resumed feed keeps what was saved with it before.
		const session = toFeedingSession(
			feedingInProgress,
			new Date().toISOString(),
		);
		setDialog({
			owner,
			save: (updated) => {
				if (flat && (!owner || !store?.hasRow(TABLE_IDS.PROFILES, owner)))
					return false;
				dispatch({ session: updated, type: 'finish' });
			},
			session: { ...savedSession, ...session },
			type: 'manualFeed',
		});
	};

	const startOrResumePump = (side: PumpingSide) => {
		const { dispatch, resumable } = pumps[side];
		if (resumable) {
			dispatch({ session: resumable, type: 'resume' });
			return;
		}

		dispatch({
			pump: { ...newTimer(), side },
			type: 'start',
		});
	};

	const endPump = (pump: RunningPump) => {
		pumps[pump.side].dispatch({
			endTime: new Date().toISOString(),
			type: 'stop',
		});
		setDialog({ id: pump.sessionId, type: 'finishPump' });
	};

	const feedingView = (kind: FeedingKind, feeding: RunningFeeding) => (
		<RunningView
			activity={<RunningFeedingLabel feeding={feeding} />}
			endLabel={
				<fbt desc="Label on a button to mark the current feeding session as done">
					End Feeding
				</fbt>
			}
			flat={flat}
			kind={kind}
			onEnd={endFeeding}
			onEnterTimeManually={enterTimeManually}
			startTime={feeding.startTime}
			testId="feeding-timer"
		/>
	);

	return (
		<section className={flat ? 'w-full border-y py-3' : 'w-full'}>
			<div className="grid gap-4">
				<div className="grid grid-cols-2 gap-4 items-start">
					{BREASTS.map((breast) => {
						const { pump, resumable } = pumps[breast];

						if (feedingInProgress && runningKind === breast) {
							return (
								<div className={flat ? 'min-w-0' : undefined} key={breast}>
									{feedingView(breast, feedingInProgress)}
								</div>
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
									flat={flat}
									key={breast}
									kind={breast}
									onEnd={() => endPump(pump)}
									onEnterTimeManually={() =>
										setDialog({
											session: toPumpingSession(pump, new Date().toISOString()),
											type: 'manualPump',
										})
									}
									startTime={pump.startTime}
									testId={`pump-timer-${breast}`}
								/>
							);
						}

						return (
							<div
								className={flat ? 'grid min-w-0 gap-2' : 'grid gap-2'}
								key={breast}
							>
								{feedingEnabled && !feedingInProgress && (
									<TrackerButton
										badge={getBreastBadge(breast, nextBreast, resumableKind)}
										className={flat ? 'min-h-11' : 'h-24 text-lg'}
										flat={flat}
										kind={breast}
										onClick={() => startOrResume(breast)}
									/>
								)}
								<div className="relative">
									<Button
										className={
											flat
												? 'h-auto min-h-11 w-full whitespace-normal py-2'
												: `w-full h-10 bg-transparent hover:bg-transparent border-2 ${KIND_CLASS_NAMES[breast].outline}`
										}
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
											flat={flat}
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
					: feedingEnabled &&
						!feedingInProgress && (
							<TrackerButton
								badge={resumableKind === 'bottle' ? 'resume' : undefined}
								className={flat ? 'min-h-11' : 'h-16 text-lg'}
								flat={flat}
								kind="bottle"
								onClick={() => startOrResume('bottle')}
							/>
						)}
			</div>

			{dialog?.type === 'manualFeed' && (
				<FeedingForm
					draft={
						flat
							? { feature: 'trackFeeding', id: dialog.owner ?? '' }
							: undefined
					}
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
				<BottleFinishDialog
					onClose={closeDialog}
					owner={flat ? dialog.owner : undefined}
					sessionId={dialog.id}
				/>
			)}
			{dialog?.type === 'manualPump' && (
				<PumpingForm
					onClose={closeDialog}
					onSave={(session) =>
						pumps[dialog.session.side].dispatch({ session, type: 'finish' })
					}
					preview={flat}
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
		</section>
	);
}

interface RunningViewProps {
	activity: ReactNode;
	endLabel: ReactNode;
	flat?: boolean;
	kind: FeedingKind;
	onEnd: () => void;
	onEnterTimeManually: () => void;
	startTime: string;
	testId: string;
}

function RunningView({
	activity,
	endLabel,
	flat,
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
			className={
				flat
					? 'flex min-w-0 flex-col items-start gap-2 border-b pb-3'
					: `flex flex-col items-center gap-2 p-3 rounded-lg text-center ${classNames.card}`
			}
		>
			<p className={`font-medium ${classNames.text}`}>{activity}</p>
			<p
				className={flat ? 'text-xl tabular-nums' : 'text-3xl font-bold'}
				data-testid={testId}
			>
				{formatDurationShort(elapsedTime)}
			</p>
			<p className="text-xs text-muted-foreground">
				<fbt desc="Label indicating the start time of the current feeding session">
					Start
				</fbt>
				: {format(startTime, timeFormat === '24h' ? 'HH:mm' : 'p')}
			</p>
			<Button
				className={`w-full text-white ${classNames.button} ${flat ? 'h-auto min-h-12 whitespace-normal py-2' : 'h-12'}`}
				onClick={onEnd}
			>
				{endLabel}
			</Button>
			<Button
				className={
					flat
						? 'min-h-11 whitespace-normal px-0 text-left'
						: 'h-auto py-1 text-xs text-muted-foreground'
				}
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
	flat,
	type,
}: {
	className: string;
	flat?: boolean;
	type: 'next' | 'resume';
}) {
	const label =
		type === 'next' ? (
			<fbt desc="Badge on a button that tells the user that they should use this breast for the next feeding session">
				Next
			</fbt>
		) : (
			<fbt desc="Badge on a button that tells the user that they can resume the last feeding session">
				Resume
			</fbt>
		);
	return flat ? (
		<p className="text-xs text-muted-foreground">{label}</p>
	) : (
		<Badge className={`absolute -top-2 -right-2 ${className} text-white`}>
			{label}
		</Badge>
	);
}

interface TrackerButtonProps {
	badge?: 'next' | 'resume';
	className: string;
	flat?: boolean;
	kind: FeedingKind;
	onClick: () => void;
}

function TrackerButton({
	badge,
	className,
	flat,
	kind,
	onClick,
}: TrackerButtonProps) {
	const classNames = KIND_CLASS_NAMES[kind];

	return (
		<div className="relative">
			<Button
				className={
					flat
						? `h-auto w-full whitespace-normal py-2 ${className}`
						: `w-full text-white ${className} ${classNames.button}`
				}
				onClick={onClick}
				size="lg"
				variant={flat ? 'outline' : undefined}
			>
				<TrackerButtonLabel kind={kind} />
			</Button>
			{badge && (
				<StatusBadge className={classNames.badge} flat={flat} type={badge} />
			)}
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
