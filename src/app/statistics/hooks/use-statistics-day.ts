import { addDays, startOfDay } from 'date-fns';
import { useEffect, useState } from 'react';

export function useStatisticsDay(): number {
	const [dayStart, setDayStart] = useState(() =>
		startOfDay(new Date()).getTime(),
	);

	useEffect(() => {
		let timer: number;
		const update = () => {
			const now = new Date();
			const today = startOfDay(now);
			setDayStart(today.getTime());
			window.clearTimeout(timer);
			timer = window.setTimeout(
				update,
				startOfDay(addDays(today, 1)).getTime() - now.getTime(),
			);
		};

		update();
		document.addEventListener('visibilitychange', update);
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener('visibilitychange', update);
		};
	}, []);

	return dayStart;
}
