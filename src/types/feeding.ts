import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import {
	combineLocalDateAndTime,
	locationFormFields,
	optionalNumberCell,
	optionalPositiveNumberCell,
	optionalStringCell,
	parseLocationFormFields,
} from './schema-utils';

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

export const feedingFormSchema = z.object({
	amount: z.string().refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	}),
	breast: breastSchema,
	contents: bottleContentsSchema,
	date: z.string().min(1),
	duration: z.string().refine((value) => value === '' || Number(value) >= 0, {
		message: 'Duration must not be negative',
	}),
	...locationFormFields,
	notes: z.string().optional(),
	time: z.string().min(1),
	type: z.enum(['breast', 'bottle']),
});

export type FeedingFormValues = z.infer<typeof feedingFormSchema>;

export const feedingSessionFormToDataSchema = feedingFormSchema.transform(
	(values) => {
		// An empty duration means none was recorded.
		const durationInMinutes = Number(values.duration);
		const startTime = combineLocalDateAndTime(values.date, values.time);
		const endTime = new Date(
			startTime.getTime() + durationInMinutes * 60 * 1000,
		);

		return {
			amount: values.amount, // In the unit the user entered it.
			breast: values.breast,
			contents: values.contents,
			type: values.type,
			...feedingSessionTimingSchema.parse({
				endTime: endTime.toISOString(),
				...parseLocationFormFields(values),
				notes: values.notes,
				startTime: startTime.toISOString(),
			}),
		};
	},
);

export type FeedingSessionFormData = z.infer<
	typeof feedingSessionFormToDataSchema
>;

export function parseFeedingFormValues(
	values: FeedingFormValues,
): FeedingSessionFormData {
	return feedingSessionFormToDataSchema.parse(values);
}
