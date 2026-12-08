import type { RunningFeeding } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';
import { Duration, format, intervalToDuration } from 'date-fns';
import { Milk } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	useFeedingSession,
	useLastBottleContents,
} from '@/hooks/use-feeding-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import { formatDurationShort } from '@/utils/format-duration-short';
import { useFeedingTimer } from '../hooks/use-feeding-timer';
import { toFeedingSession } from '../state/feeding-timer';
import BottleFinishDialog from './bottle-finish-dialog';
import FeedingForm from './feeding-form';

type FeedingKind = 'bottle' | 'left' | 'right';

const KIND_CLASS_NAMES: Record<
	FeedingKind,
	{ badge: string; button: string; card: string; text: string }
> = {
	bottle: {
		badge: 'bg-bottle-dark',
		button: 'bg-bottle hover:bg-bottle-dark',
		card: 'bg-bottle/10 border border-bottle/30',
		text: 'text-bottle-dark',
	},
	left: {
		badge: 'bg-left-breast',
		button: 'bg-left-breast hover:bg-left-breast-dark',
		card: 'bg-left-breast/10 border border-left-breast/30',
		text: 'text-left-breast-dark',
	},
	right: {
		badge: 'bg-right-breast',
		button: 'bg-right-breast hover:bg-right-breast-dark',
		card: 'bg-right-breast/10 border border-right-breast/30',
		text: 'text-right-breast-dark',
	},
};

function getKind(feeding: FeedingSession | RunningFeeding): FeedingKind {
	return feeding.type === 'bottle' ? 'bottle' : feeding.breast;
}

function getBreastBadge(
	breast: 'left' | 'right',
	nextBreast: 'left' | 'right',
	resumableKind: FeedingKind | undefined,
): 'next' | 'resume' | undefined {
	if (resumableKind === breast) return 'resume';
	// A breastfeed that can be resumed replaces the hint for the next breast.
	if (resumableKind === 'left' || resumableKind === 'right') return undefined;
	return nextBreast === breast ? 'next' : undefined;
}

interface FeedingTrackerProps {
	nextBreast: 'left' | 'right';
	resumableSession?: FeedingSession;
}

function useElapsedTime(startTime: string | undefined): Duration {
	const [elapsedTime, setElapsedTime] = useState<Duration>({ seconds: 0 });

	useEffect(() => {
		if (!startTime) return;

		const start = new Date(startTime);
		const update = () =>
			setElapsedTime(intervalToDuration({ end: new Date(), start }));

		update();
		const interval = setInterval(update, 1000);
		return () => clearInterval(interval);
	}, [startTime]);

	return elapsedTime;
}

export default function FeedingTracker({
	nextBreast,
	resumableSession,
}: FeedingTrackerProps) {
	const [manualSession, setManualSession] = useState<FeedingSession | null>(
		null,
	);
	const [finishingBottleId, setFinishingBottleId] = useState<string | null>(
		null,
	);
	const [timer, dispatch] = useFeedingTimer();
	const feedingInProgress =
		timer.status === 'running' ? timer.feeding : undefined;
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

		const base = { sessionId: nanoid(), startTime: new Date().toISOString() };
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
			setFinishingBottleId(feedingInProgress.sessionId);
		}
	};

	const enterTimeManually = () => {
		if (!feedingInProgress) return;

		// A resumed feed keeps what was saved with it before.
		setManualSession({
			...savedSession,
			...toFeedingSession(feedingInProgress, new Date().toISOString()),
		} as FeedingSession);
	};

	const handleManualSave = (session: FeedingSession) => {
		dispatch({ session, type: 'finish' });
		setManualSession(null);
	};

	return (
		<div className="w-full">
			{!feedingInProgress ? (
				<div className="grid gap-4">
					<div className="grid grid-cols-2 gap-4">
						{(['left', 'right'] as const).map((breast) => (
							<TrackerButton
								badge={getBreastBadge(breast, nextBreast, resumableKind)}
								className="h-24 text-lg"
								key={breast}
								kind={breast}
								onClick={() => startOrResume(breast)}
							/>
						))}
					</div>
					<TrackerButton
						badge={resumableKind === 'bottle' ? 'resume' : undefined}
						className="h-16 text-lg"
						kind="bottle"
						onClick={() => startOrResume('bottle')}
					/>
				</div>
			) : (
				<RunningFeedingView
					feeding={feedingInProgress}
					onEnd={endFeeding}
					onEnterTimeManually={enterTimeManually}
				/>
			)}
			{manualSession && (
				<FeedingForm
					feeding={manualSession}
					onClose={() => setManualSession(null)}
					onSave={handleManualSave}
					title={
						<fbt desc="Title of the dialog to add a feeding entry manually">
							Add Feeding Entry
						</fbt>
					}
				/>
			)}
			{finishingBottleId && (
				<BottleFinishDialog
					onClose={() => setFinishingBottleId(null)}
					sessionId={finishingBottleId}
				/>
			)}
		</div>
	);
}

function RunningFeedingView({
	feeding,
	onEnd,
	onEnterTimeManually,
}: {
	feeding: RunningFeeding;
	onEnd: () => void;
	onEnterTimeManually: () => void;
}) {
	const elapsedTime = useElapsedTime(feeding.startTime);
	const [timeFormat] = useTimeFormat();
	const classNames = KIND_CLASS_NAMES[getKind(feeding)];

	return (
		<div className="flex flex-col items-center gap-4">
			<div className="text-center mb-2 w-full">
				<div className={`p-3 rounded-lg ${classNames.card}`}>
					<p className={`text-lg font-medium ${classNames.text}`}>
						<RunningFeedingLabel feeding={feeding} />
					</p>
					<div className="mt-2">
						<p className="text-3xl font-bold" data-testid="feeding-timer">
							{formatDurationShort(elapsedTime)}
						</p>
						<p className="text-xs text-muted-foreground mt-1">
							<fbt desc="Label indicating the start time of the current feeding session">
								Start
							</fbt>
							:{' '}
							{format(feeding.startTime, timeFormat === '24h' ? 'HH:mm' : 'p')}
						</p>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-2 gap-4 w-full">
				<Button
					className={`h-16 ${classNames.button}`}
					onClick={onEnd}
					size="lg"
				>
					<fbt desc="Label on a button to mark the current feeding session as done">
						End Feeding
					</fbt>
				</Button>
				<Button
					className="h-16"
					onClick={onEnterTimeManually}
					size="lg"
					variant="outline"
				>
					<fbt desc="Label on a button to mark the current feeding session as done and to enter the duration of the session by manually">
						Enter Time Manually
					</fbt>
				</Button>
			</div>
			{feeding.type === 'bottle' && (
				<p className="text-xs text-muted-foreground text-center">
					<fbt desc="Hint below a running bottle feeding timer">
						Forgot to stop? You can remove the duration when finishing.
					</fbt>
				</p>
			)}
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
