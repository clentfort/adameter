import type { DiaperChange, DiaperProduct } from '@/types/diaper';
import { createDiaperChanges } from './factories/diaper-change';

export const allChanges: DiaperChange[] = createDiaperChanges([
	{
		diaperProductId: 'product-a',
		timestamp: '2026-02-01T10:00:00.000Z',
	},
	{
		diaperProductId: 'product-r',
		timestamp: '2026-02-02T10:00:00.000Z',
	},
	{
		containsStool: true,
		diaperProductId: 'product-b',
		timestamp: '2026-02-03T10:00:00.000Z',
	},
	{
		diaperProductId: 'product-r',
		timestamp: '2026-02-04T10:00:00.000Z',
	},
	{
		containsUrine: false,
		pottyUrine: true,
		timestamp: '2026-02-05T10:00:00.000Z',
	},
]);

export const products: DiaperProduct[] = [
	{ costPerDiaper: 0.3, id: 'product-a', isReusable: false, name: 'Brand A' },
	{ costPerDiaper: 0.5, id: 'product-b', isReusable: false, name: 'Brand B' },
	{
		costPerDiaper: 0.4,
		id: 'product-r',
		isReusable: true,
		name: 'Reusable Hero',
		upfrontCost: 0.6,
	},
];
