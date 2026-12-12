import { z } from 'zod';
import { combineLocalDateAndTime, optionalStringCell } from './schema-utils';

export const sessionFormSchema = z.object({
	amount: z.string().refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	}),
	date: z.string().min(1),
	duration: z.string().refine((value) => value === '' || Number(value) >= 0, {
		message: 'Duration must not be negative',
	}),
	notes: z.string().optional(),
	time: z.string().min(1),
});

export type SessionFormValues = z.infer<typeof sessionFormSchema>;

export function parseSessionFields(
	values: SessionFormValues,
	ctx: z.RefinementCtx,
) {
	const startTime = combineLocalDateAndTime(values.date, values.time);
	const endTime = new Date(
		startTime.getTime() + Number(values.duration) * 60 * 1000,
	);

	if (!Number.isFinite(endTime.getTime())) {
		ctx.addIssue({
			code: 'custom',
			message: 'Session end time is out of range',
			path: ['duration'],
		});
		return z.NEVER;
	}

	return {
		amount: values.amount, // In the unit the user entered it.
		endTime: endTime.toISOString(),
		notes: optionalStringCell.parse(values.notes),
		startTime: startTime.toISOString(),
	};
}
