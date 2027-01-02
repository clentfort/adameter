import type { RunningFeeding, RunningPump } from '@/types/active-session';
import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { nanoid } from 'nanoid';
import { useState } from 'react';
import {
	useFeedingSession,
	useLastBottleContents,
} from '@/hooks/use-feeding-sessions';
import { useSelectedProfileId } from '@/hooks/use-selected-profile-id';
import { toFeedingSession } from '../state/feeding-timer';
import { toPumpingSession } from '../state/pump-timer';
import { useFeedingTimer } from './use-feeding-timer';
import { usePumpTimer } from './use-pump-timer';
import { useResumablePump } from './use-resumable-session';

export type Breast = 'left' | 'right';
export type FeedingKind = 'bottle' | Breast;

export const BREASTS: readonly Breast[] = ['left', 'right'];

function getKind(feeding: FeedingSession | RunningFeeding): FeedingKind {
	return feeding.type === 'bottle' ? 'bottle' : feeding.breast;
}

export function getBreastBadge(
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
			save: (session: FeedingSession) => void;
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

/** Running timers of the feeding page and what its buttons do. */
export function useFeedingControls(resumableSession?: FeedingSession) {
	const [owner] = useSelectedProfileId();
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

		const stopped = dispatch({
			endTime: new Date().toISOString(),
			sessionId: feedingInProgress.sessionId,
			type: 'stop',
		});
		if (stopped && feedingInProgress.type === 'bottle') {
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
			// Bound to this child's timer, whoever is selected when it is saved.
			save: (updated) => {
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
		const stopped = pumps[pump.side].dispatch({
			endTime: new Date().toISOString(),
			sessionId: pump.sessionId,
			type: 'stop',
		});
		if (stopped) setDialog({ id: pump.sessionId, type: 'finishPump' });
	};

	const enterPumpTimeManually = (pump: RunningPump) => {
		setDialog({
			session: toPumpingSession(pump, new Date().toISOString()),
			type: 'manualPump',
		});
	};

	return {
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
	};
}
