import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { useCallback, useEffect, useState } from 'react';
import { useLatestFeedingSessionRecord } from '@/hooks/use-feeding-sessions';
import { useLatestPump } from '@/hooks/use-pumping-sessions';

const RESUME_WINDOW_MS = 5 * 60_000;

/**
 * Returns the session while it ended less than five minutes ago.
 */
function useWithinResumeWindow<T extends { endTime: string }>(
	latestSession: T | undefined,
): T | undefined {
	const [resumableSession, setResumableSession] = useState<T | undefined>();

	const manageTimeout = useCallback(() => {
		const elapsed = latestSession
			? Date.now() - Date.parse(latestSession.endTime)
			: Number.NaN;
		if (!latestSession || !(elapsed >= 0 && elapsed < RESUME_WINDOW_MS)) {
			setResumableSession(undefined);
			return;
		}

		setResumableSession(latestSession);
		return setTimeout(() => {
			setResumableSession(undefined);
		}, RESUME_WINDOW_MS - elapsed);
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
	return useWithinResumeWindow(useLatestPump(side));
}
