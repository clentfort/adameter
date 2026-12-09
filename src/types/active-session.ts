import { z } from 'zod';
import { bottleContentsSchema } from './feeding';

/**
 * Timers that are running right now live in the active sessions table, one
 * row per timer. Row ids are fixed, so every device writes to the same row
 * and a child can never have two feeding timers at once.
 */
export function getFeedingTimerRowId(profileId: string): string {
	return `feeding:${profileId}`;
}

const runningFeedingBaseSchema = z.object({
	sessionId: z.string().min(1), // Id of the feeding session saved on stop.
	startTime: z.string().min(1),
});

export const runningBreastFeedingSchema = runningFeedingBaseSchema.extend({
	breast: z.enum(['left', 'right']),
	type: z.literal('breast'),
});

export const runningBottleFeedingSchema = runningFeedingBaseSchema.extend({
	contents: bottleContentsSchema,
	type: z.literal('bottle'),
});

export const runningFeedingSchema = z.discriminatedUnion('type', [
	runningBreastFeedingSchema,
	runningBottleFeedingSchema,
]);

export type RunningFeeding = z.infer<typeof runningFeedingSchema>;
