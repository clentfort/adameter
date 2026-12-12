import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import { optionalPositiveNumberCell, optionalStringCell } from './schema-utils';
import { parseSessionFields, sessionFormSchema } from './session-form';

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

export const pumpingFormSchema = sessionFormSchema.extend({
	side: pumpingSideSchema,
});

export type PumpingFormValues = z.infer<typeof pumpingFormSchema>;

export const pumpingFormToDataSchema = pumpingFormSchema.transform(
	(values, ctx) => ({
		...parseSessionFields(values, ctx),
		side: values.side,
	}),
);

export type PumpingFormData = z.infer<typeof pumpingFormToDataSchema>;
