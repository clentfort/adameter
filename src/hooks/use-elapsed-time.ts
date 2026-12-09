import type { Duration } from 'date-fns';
import { intervalToDuration } from 'date-fns';
import { useEffect, useState } from 'react';

/**
 * The time since `startTime`, updated every second.
 */
export function useElapsedTime(startTime: string | undefined): Duration {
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
