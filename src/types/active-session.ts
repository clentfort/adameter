import { z } from 'zod';

/**
 * Timers that are running right now live in the active sessions table, one
 * row per timer. Row ids are fixed, so every device writes to the same row
 * and a child can never have two feeding timers at once.
 */
export function getFeedingTimerRowId(profileId: string): string {
	return `feeding:${profileId}`;
}

export const runningBreastFeedingSchema = z.object({
	breast: z.enum(['left', 'right']),
	sessionId: z.string().min(1), // Id of the feeding session saved on stop.
	startTime: z.string().min(1),
	type: z.literal('breast'),
});

export const runningFeedingSchema = z.discriminatedUnion('type', [
	runningBreastFeedingSchema,
]);

export type RunningFeeding = z.infer<typeof runningFeedingSchema>;
