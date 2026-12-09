import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import {
	combineLocalDateAndTime,
	optionalPositiveNumberCell,
	optionalStringCell,
} from './schema-utils';

export const pumpingSideSchema = z.enum(['left', 'right', 'both']);

export type PumpingSide = z.infer<typeof pumpingSideSchema>;

// Pumping belongs to the household, so sessions have no profile id.
export const pumpingSessionDataSchema = z.object({
	amountLeft: optionalPositiveNumberCell, // In ml.
	amountRight: optionalPositiveNumberCell, // In ml.
	endTime: z.string().min(1),
	notes: optionalStringCell,
	side: pumpingSideSchema,
	startTime: z.string().min(1),
});

export const pumpingSessionSchema = baseEntitySchema.extend(
	pumpingSessionDataSchema.shape,
);

export type PumpingSession = z.infer<typeof pumpingSessionSchema>;

export function pumpsLeft(side: PumpingSide): boolean {
	return side !== 'right';
}

export function pumpsRight(side: PumpingSide): boolean {
	return side !== 'left';
}

const amountField = z
	.string()
	.refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	});

export const pumpingFormSchema = z.object({
	amountLeft: amountField,
	amountRight: amountField,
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
		// Amounts stay in the unit the user entered them in.
		amountLeft: pumpsLeft(values.side) ? values.amountLeft : '',
		amountRight: pumpsRight(values.side) ? values.amountRight : '',
		endTime: endTime.toISOString(),
		notes: optionalStringCell.parse(values.notes),
		side: values.side,
		startTime: startTime.toISOString(),
	};
});

export type PumpingFormData = z.infer<typeof pumpingFormToDataSchema>;
