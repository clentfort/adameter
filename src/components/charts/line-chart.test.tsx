import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockChart, mockDestroy, runIdleCallback } from '@/test-utils/chart';
import LineChart from './line-chart';

vi.mock('chartjs-adapter-date-fns', () => ({}));

describe('LineChart', () => {
	it('should render and initialize chart with minimal props', () => {
		const mockData = [{ x: new Date(), y: 10 }];
		render(
			<LineChart
				data={mockData}
				datasetLabel="Test Dataset"
				emptyStateMessage="No data"
				title="Test Chart"
				xAxisLabel="Time"
				yAxisLabel="Value"
			/>,
		);

		runIdleCallback();

		expect(screen.getByRole('graphics-document')).toBeInTheDocument();
		expect(mockChart).toHaveBeenCalledTimes(1);
		expect(mockChart).toHaveBeenCalledWith(
			expect.any(Object),
			expect.objectContaining({
				data: expect.objectContaining({
					datasets: expect.arrayContaining([
						expect.objectContaining({
							data: mockData,
							label: 'Test Dataset',
							pointHoverRadius: 7,
							pointRadius: 5,
						}),
					]),
				}),
				options: expect.objectContaining({
					scales: expect.objectContaining({
						x: expect.objectContaining({
							title: expect.objectContaining({ text: 'Time' }),
						}),
						y: expect.objectContaining({
							title: expect.objectContaining({ text: 'Value' }),
						}),
					}),
				}),
				type: 'line',
			}),
		);
	});

	it('should destroy chart instance on unmount', () => {
		const mockData = [{ x: new Date(), y: 10 }];
		const { unmount } = render(
			<LineChart
				data={mockData}
				datasetLabel="Test Dataset"
				emptyStateMessage="No data"
				title="Test Chart"
				xAxisLabel="Time"
				yAxisLabel="Value"
			/>,
		);

		runIdleCallback();

		expect(mockChart).toHaveBeenCalledTimes(1);
		unmount();
		expect(mockDestroy).toHaveBeenCalledTimes(1);
	});

	it('should display empty state message when no data is provided', () => {
		render(
			<LineChart
				data={[]}
				datasetLabel="Test Dataset"
				emptyStateMessage="No data to display"
				title="Test Chart"
				xAxisLabel="Time"
				yAxisLabel="Value"
			/>,
		);

		expect(screen.getByText('No data to display')).toBeInTheDocument();
		expect(mockChart).not.toHaveBeenCalled();
	});

	it('formats range legends, axis ticks and time tooltips', () => {
		const mockData = [
			{ x: new Date('2023-01-01'), y: 10.56 },
			{ x: 1_672_617_600_000, y: 11 }, // number timestamp
		];
		const mockRangeData = [{ x: new Date('2023-01-01'), yMax: 12, yMin: 8 }];

		const { rerender } = render(
			<LineChart
				data={mockData}
				datasetLabel="Main Dataset"
				emptyStateMessage="No data"
				forecastDate={new Date('2023-01-02')}
				rangeData={mockRangeData}
				rangeLabel="Expected Range"
				title="Test Chart"
				xAxisLabel="X Axis"
				xAxisType="linear"
				yAxisLabel="Y Axis"
				yAxisUnit="kg"
			/>,
		);

		runIdleCallback();

		expect(mockChart).toHaveBeenCalled();
		const chartConfig = mockChart.mock.calls.at(-1)![1] as {
			options: {
				plugins: {
					legend: { labels: { filter: (item: { text: string }) => boolean } };
					tooltip: {
						callbacks: {
							label: (item: {
								dataset: { label?: string };
								parsed: { y: number | null };
							}) => string;
							title: (items: { parsed: { x: number | null } }[]) => string;
						};
						filter: (item: { dataset: { label?: string } }) => boolean;
					};
				};
				scales: {
					x: { ticks: { callback: (val: number | string) => string } };
					y: { ticks: { callback: (val: number | string) => string } };
				};
			};
		};

		// Legend filter
		const legendFilter = chartConfig.options.plugins.legend.labels.filter;
		expect(legendFilter({ text: 'Main Dataset' })).toBe(true);
		expect(legendFilter({ text: 'Expected Range' })).toBe(false);

		// X Axis Ticks
		const xAxisTickCallback = chartConfig.options.scales.x.ticks.callback;
		expect(xAxisTickCallback(12)).toBe('12 mo');

		// Rerender with data.length = 0 to hit empty state
		rerender(
			<LineChart
				data={[]}
				datasetLabel="Main Dataset"
				emptyStateMessage="No data"
				rangeData={[]}
				title="Test Chart"
				xAxisLabel="X"
				yAxisLabel="Y"
			/>,
		);
		runIdleCallback();

		expect(screen.getByText('No data')).toBeInTheDocument();
		expect(mockDestroy).toHaveBeenCalledTimes(1);

		rerender(
			<LineChart
				data={[{ x: 50, y: 15 }]}
				datasetLabel="Main Dataset"
				emptyStateMessage="No data"
				forecastDate={300}
				title="Test Chart"
				xAxisLabel="X Axis"
				xAxisType="linear"
				yAxisLabel="Y Axis"
			/>,
		);
		runIdleCallback();

		expect(mockChart.mock.calls.at(-1)![1]).toMatchObject({
			options: { scales: { x: { max: 300 } } },
		});
		rerender(
			<LineChart
				data={mockData}
				datasetLabel="Main Dataset"
				emptyStateMessage="No data"
				rangeData={mockRangeData}
				title="Test Chart"
				xAxisLabel="X"
				xAxisType="time"
				yAxisLabel="Y"
				yAxisUnit="kg"
			/>,
		);
		runIdleCallback();
		const timeConfig = mockChart.mock.calls.at(-1)![1] as typeof chartConfig;
		const defaultTooltip = timeConfig.options.plugins.tooltip.callbacks;

		expect(
			defaultTooltip.label({
				dataset: { label: 'Main Dataset' },
				parsed: { y: 10.56 },
			}),
		).toBe('Main Dataset: 10.56 kg');

		// Time axis title
		expect(
			defaultTooltip.title([
				{ parsed: { x: new Date('2023-01-01').getTime() } },
			]),
		).toBe('01. January 2023');

		// Tooltip filter
		expect(
			timeConfig.options.plugins.tooltip.filter({
				dataset: { label: 'Main Dataset' },
			}),
		).toBe(true);
		expect(
			timeConfig.options.plugins.tooltip.filter({
				dataset: { label: 'Range Min' },
			}),
		).toBe(false);

		expect(timeConfig.options.scales.y.ticks.callback(10.23)).toBe('10.2 kg');
	});

	it('handles missing tooltip values and forecast bounds', () => {
		const mockData = [{ x: new Date('2023-01-01'), y: 10.56 }];
		const mockRangeData = [{ x: new Date('2023-01-01'), yMax: 12, yMin: 8 }];

		const { rerender } = render(
			<LineChart
				data={mockData}
				datasetLabel="Main"
				emptyStateMessage="No data"
				forecastDate={1_672_617_600_000}
				rangeData={mockRangeData}
				rangeLabel="Range"
				title="Test Chart"
				xAxisLabel="Time"
				yAxisLabel="Value"
				yAxisUnit="kg"
			/>,
		);

		runIdleCallback();

		type MockChartConfig = {
			data: { datasets: { pointHoverRadius: number }[] };
			options: {
				plugins: {
					tooltip: {
						callbacks: {
							label: (item: {
								dataset: { label: string };
								parsed: { y: number | null };
							}) => string;
							title: (items: { parsed: { x: number | null } }[]) => string;
						};
					};
				};
				scales: {
					x: { max?: number; min?: number };
					y: { ticks: { callback: (val: number) => string | number } };
				};
			};
		};

		const getLatestConfig = () =>
			mockChart.mock.calls.at(-1)![1] as MockChartConfig;

		let chartConfig = getLatestConfig();
		const tooltipCallbacks = chartConfig.options.plugins.tooltip.callbacks;

		// Hit tooltip label for range
		expect(
			tooltipCallbacks.label({
				dataset: { label: 'Range' },
				parsed: { y: 8 },
			}),
		).toBe('');

		// Hit default label with unit
		expect(
			tooltipCallbacks.label({
				dataset: { label: 'Main' },
				parsed: { y: 10.56 },
			}),
		).toBe('Main: 10.56 kg');

		// Hit tooltip title for empty/invalid items
		expect(tooltipCallbacks.title([])).toBe('');
		expect(tooltipCallbacks.title([{ parsed: { x: null } }])).toBe('');

		// Hit default time axis title
		const date = new Date('2023-01-01');
		expect(tooltipCallbacks.title([{ parsed: { x: date.getTime() } }])).toBe(
			'01. January 2023',
		);

		// Hit number forecast date
		expect(chartConfig.options.scales.x.max).toBe(1_672_617_600_000);

		// Hit Y axis tick without unit
		rerender(
			<LineChart
				data={mockData}
				datasetLabel="Main"
				emptyStateMessage="No data"
				title="Test Chart"
				xAxisLabel="Time"
				yAxisLabel="Value"
			/>,
		);
		runIdleCallback();
		chartConfig = getLatestConfig();
		expect(chartConfig.options.scales.y.ticks.callback(10.55)).toBe(10.6);

		// Hit Date forecast and time axis with empty data but non-empty range
		rerender(
			<LineChart
				data={[]}
				datasetLabel="Main"
				emptyStateMessage="No data"
				forecastDate={new Date('2023-01-02')}
				rangeData={mockRangeData}
				title="Test Chart"
				xAxisLabel="Time"
				xAxisType="time"
				yAxisLabel="Value"
			/>,
		);
		runIdleCallback();
		chartConfig = getLatestConfig();
		expect(chartConfig.options.scales.x.max).toBe(
			new Date('2023-01-02').getTime(),
		);
		expect(chartConfig.options.scales.x.min).toBeUndefined();

		// Hit linear axis tooltip title default branch
		rerender(
			<LineChart
				data={[{ x: 10, y: 10 }]}
				datasetLabel="Main"
				emptyStateMessage="No data"
				title="Test Chart"
				xAxisLabel="Time"
				xAxisType="linear"
				yAxisLabel="Value"
			/>,
		);
		runIdleCallback();
		chartConfig = getLatestConfig();
		expect(
			chartConfig.options.plugins.tooltip.callbacks.title([
				{ parsed: { x: 10.5 } },
			]),
		).toBe('10.5 mo');
	});

	it('re-creations destroy previous chart instance', () => {
		const initialData = [{ x: new Date('2023-01-01'), y: 10 }];
		const { rerender } = render(
			<LineChart
				data={initialData}
				datasetLabel="Initial Dataset"
				emptyStateMessage="No data"
				title="Test Chart"
				xAxisLabel="X"
				yAxisLabel="Y"
			/>,
		);

		runIdleCallback();

		const updatedData = [
			{ x: new Date('2023-01-01'), y: 10 },
			{ x: 1_672_617_600_000, y: 20 },
		];

		rerender(
			<LineChart
				data={updatedData}
				datasetLabel="Updated Dataset"
				emptyStateMessage="No data"
				forecastDate={new Date('2023-01-05')}
				title="Test Chart"
				xAxisLabel="X"
				yAxisLabel="Y"
			/>,
		);

		runIdleCallback();

		expect(mockChart).toHaveBeenCalledTimes(2);
		expect(mockDestroy).toHaveBeenCalledTimes(1);
	});
});
