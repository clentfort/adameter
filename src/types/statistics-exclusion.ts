import { z } from 'zod';

export const statisticsExclusionCategorySchema = z.enum([
	'feeding',
	'diaper',
	'both',
]);

export const statisticsExclusionDataSchema = z
	.object({
		category: statisticsExclusionCategorySchema,
		from: z.iso.date(),
		to: z.iso.date(),
	})
	.refine(({ from, to }) => from <= to, { path: ['to'] });

export const statisticsExclusionSchema = z
	.object({ id: z.string() })
	.and(statisticsExclusionDataSchema);

export type StatisticsExclusion = z.infer<typeof statisticsExclusionSchema>;
