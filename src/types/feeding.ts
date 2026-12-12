import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import {
	locationFormFields,
	optionalNumberCell,
	optionalPositiveNumberCell,
	optionalStringCell,
	parseLocationFormFields,
} from './schema-utils';
import { parseSessionFields, sessionFormSchema } from './session-form';

const breastSchema = z.enum(['left', 'right']);

export const bottleContentsSchema = z.enum([
	'breastMilk',
	'formula',
	'mixed',
	'unspecified',
]);

export type BottleContents = z.infer<typeof bottleContentsSchema>;

// `endTime === startTime` means no duration was recorded.
const feedingSessionTimingSchema = z.object({
	endTime: z.string().min(1),
	locationLatitude: optionalNumberCell,
	locationLongitude: optionalNumberCell,
	notes: optionalStringCell,
	startTime: z.string().min(1),
});

const breastFeedingSessionDataSchema = feedingSessionTimingSchema.extend({
	breast: breastSchema,
	type: z.literal('breast'),
});

const bottleFeedingSessionDataSchema = feedingSessionTimingSchema.extend({
	amount: optionalPositiveNumberCell, // In ml.
	contents: bottleContentsSchema,
	type: z.literal('bottle'),
});

export const feedingSessionDataSchema = z.discriminatedUnion('type', [
	breastFeedingSessionDataSchema,
	bottleFeedingSessionDataSchema,
]);

export const feedingSessionSchema = z.discriminatedUnion('type', [
	baseEntitySchema.extend(breastFeedingSessionDataSchema.shape),
	baseEntitySchema.extend(bottleFeedingSessionDataSchema.shape),
]);

export type FeedingSessionData = z.infer<typeof feedingSessionDataSchema>;
export type FeedingSession = z.infer<typeof feedingSessionSchema>;
export type BreastFeedingSession = Extract<FeedingSession, { type: 'breast' }>;
export type BottleFeedingSession = Extract<FeedingSession, { type: 'bottle' }>;

export function isBreastFeedingSession(
	session: FeedingSession,
): session is BreastFeedingSession {
	return session.type === 'breast';
}

export function getFeedingDurationInSeconds(
	session: Pick<FeedingSession, 'endTime' | 'startTime'>,
): number {
	return Math.round(
		(new Date(session.endTime).getTime() -
			new Date(session.startTime).getTime()) /
			1000,
	);
}

export const feedingFormSchema = sessionFormSchema.extend({
	breast: breastSchema,
	contents: bottleContentsSchema,
	...locationFormFields,
	type: z.enum(['breast', 'bottle']),
});

export type FeedingFormValues = z.infer<typeof feedingFormSchema>;

export const feedingSessionFormToDataSchema = feedingFormSchema.transform(
	(values, ctx) => ({
		...parseSessionFields(values, ctx),
		...parseLocationFormFields(values),
		breast: values.breast,
		contents: values.contents,
		type: values.type,
	}),
);

export type FeedingSessionFormData = z.infer<
	typeof feedingSessionFormToDataSchema
>;

export function parseFeedingFormValues(
	values: FeedingFormValues,
): FeedingSessionFormData {
	return feedingSessionFormToDataSchema.parse(values);
}
