import { useEffect, useRef, useState } from 'react';
import { useIdleCallback } from '@/hooks/use-idle-callback';

export type CreateChart = (context: CanvasRenderingContext2D) => {
	destroy(): void;
};

export function useChartCanvas(createChart: CreateChart) {
	const chartRef = useRef<HTMLCanvasElement>(null);
	const [isReady, setIsReady] = useState(false);
	useIdleCallback(() => setIsReady(true));

	useEffect(() => {
		if (!isReady) return;
		const context = chartRef.current?.getContext('2d');
		if (!context) return;

		const chart = createChart(context);
		return () => chart.destroy();
	}, [createChart, isReady]);

	return { chartRef, isReady };
}
