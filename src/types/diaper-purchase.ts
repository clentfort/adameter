import { z } from 'zod';
import { baseEntitySchema } from './base-entity';
import { optionalBooleanCell, optionalStringCell } from './schema-utils';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const positiveIntegerCell = z.preprocess(
	(value) => (typeof value === 'string' ? Number(value.trim()) : value),
	z.number().int().positive(),
);

const nonNegativeNumberCell = z.preprocess(
	(value) => (typeof value === 'string' ? Number(value.trim()) : value),
	z.number().finite().nonnegative(),
);

export const diaperPurchaseDataSchema = z.object({
	diaperCount: positiveIntegerCell, // Total number of diapers bought.
	diaperProductId: z.string().min(1), // Reference to the purchased diaper product.
	isEstimated: optionalBooleanCell, // Created from a former manual cost per diaper.
	notes: optionalStringCell,
	purchaseDate: z.string().regex(DATE_ONLY_PATTERN), // Local date (yyyy-MM-dd).
	totalPrice: nonNegativeNumberCell, // Total price paid in the current currency.
});

export const diaperPurchaseSchema = baseEntitySchema.extend(
	diaperPurchaseDataSchema.shape,
);

export const diaperPurchaseFormSchema = z.object({
	diaperCount: z
		.string()
		.refine(
			(value) => Number.isInteger(Number(value)) && Number(value) > 0,
			'Diaper count must be a positive whole number',
		),
	notes: z.string().optional(),
	purchaseDate: z.string().regex(DATE_ONLY_PATTERN),
	totalPrice: z
		.string()
		.refine(
			(value) =>
				value.trim().length > 0 &&
				Number.isFinite(Number(value)) &&
				Number(value) >= 0,
			'Total price must be zero or more',
		),
});

export type DiaperPurchaseFormValues = z.infer<typeof diaperPurchaseFormSchema>;

export const diaperPurchaseFormToDataSchema =
	diaperPurchaseFormSchema.transform((values) => ({
		diaperCount: Number(values.diaperCount),
		notes: optionalStringCell.parse(values.notes),
		purchaseDate: values.purchaseDate,
		totalPrice: Number(values.totalPrice),
	}));

export type DiaperPurchaseFormData = z.infer<
	typeof diaperPurchaseFormToDataSchema
>;
export type DiaperPurchaseData = z.infer<typeof diaperPurchaseDataSchema>;
export type DiaperPurchase = z.infer<typeof diaperPurchaseSchema>;
