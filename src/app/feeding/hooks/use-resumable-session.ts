import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { differenceInMinutes } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLatestFeedingSessionRecord } from '@/hooks/use-feeding-sessions';
import { usePumpingSessionsSnapshot } from '@/hooks/use-pumping-sessions';

const RESUME_WINDOW_IN_MINUTES = 5;

const getIsResumable = (session: { endTime: string }) =>
	differenceInMinutes(new Date(), new Date(session.endTime)) <
	RESUME_WINDOW_IN_MINUTES;

/**
 * Returns the session while it ended less than five minutes ago.
 */
function useWithinResumeWindow<T extends { endTime: string }>(
	latestSession: T | undefined,
): T | undefined {
	const [resumableSession, setResumableSession] = useState<T | undefined>();

	const manageTimeout = useCallback(() => {
		if (!latestSession || !getIsResumable(latestSession)) {
			setResumableSession(undefined);
			return;
		}

		setResumableSession(latestSession);

		const timeUntilExpiry =
			RESUME_WINDOW_IN_MINUTES * 60 * 1000 -
			(Date.now() - new Date(latestSession.endTime).getTime());

		return setTimeout(() => {
			setResumableSession(undefined);
		}, timeUntilExpiry);
	}, [latestSession]);

	useEffect(() => {
		let timer = manageTimeout();

		const handleVisibilityChange = () => {
			if (document.visibilityState === 'hidden') {
				if (timer) clearTimeout(timer);
			} else {
				timer = manageTimeout();
			}
		};

		document.addEventListener('visibilitychange', handleVisibilityChange);

		return () => {
			if (timer) clearTimeout(timer);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	}, [manageTimeout]);

	return resumableSession;
}

export function useResumableSession(): FeedingSession | undefined {
	// Only the latest feed can be resumed, whether breast or bottle.
	return useWithinResumeWindow(useLatestFeedingSessionRecord());
}

/**
 * The latest pumping session of one side, while it can be resumed.
 */
export function useResumablePump(
	side: PumpingSide,
): PumpingSession | undefined {
	const pumpingSessions = usePumpingSessionsSnapshot();
	const latest = useMemo(
		() =>
			pumpingSessions
				.filter((session) => session.side === side)
				.reduce<PumpingSession | undefined>(
					(latest, session) =>
						!latest || session.endTime > latest.endTime ? session : latest,
					undefined,
				),
		[pumpingSessions, side],
	);

	return useWithinResumeWindow(latest);
}
