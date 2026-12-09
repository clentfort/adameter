import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import {
	combineLocalDateAndTime,
	optionalPositiveNumberCell,
	optionalStringCell,
} from './schema-utils';

export const pumpingSideSchema = z.enum(['left', 'right']);

export type PumpingSide = z.infer<typeof pumpingSideSchema>;

// Pumping belongs to the household, so sessions have no profile id. Each
// side is its own session, also when both are pumped at once.
export const pumpingSessionDataSchema = z.object({
	amount: optionalPositiveNumberCell, // In ml.
	endTime: z.string().min(1),
	notes: optionalStringCell,
	side: pumpingSideSchema,
	startTime: z.string().min(1),
});

export const pumpingSessionSchema = baseEntitySchema.extend(
	pumpingSessionDataSchema.shape,
);

export type PumpingSession = z.infer<typeof pumpingSessionSchema>;

export const pumpingFormSchema = z.object({
	amount: z.string().refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	}),
	date: z.string().min(1),
	duration: z.string().refine((value) => value === '' || Number(value) >= 0, {
		message: 'Duration must not be negative',
	}),
	notes: z.string().optional(),
	side: pumpingSideSchema,
	time: z.string().min(1),
});

export type PumpingFormValues = z.infer<typeof pumpingFormSchema>;

export const pumpingFormToDataSchema = pumpingFormSchema.transform((values) => {
	const startTime = combineLocalDateAndTime(values.date, values.time);
	const endTime = new Date(
		startTime.getTime() + Number(values.duration) * 60 * 1000,
	);

	return {
		amount: values.amount, // In the unit the user entered it.
		endTime: endTime.toISOString(),
		notes: optionalStringCell.parse(values.notes),
		side: values.side,
		startTime: startTime.toISOString(),
	};
});

export type PumpingFormData = z.infer<typeof pumpingFormToDataSchema>;
