import { z } from 'zod';
import { requiredBooleanField } from './schema-utils';

/**
 * Whether a household diaper product is offered for one child. Products
 * without a row are visible, so new products are available to every child.
 */
export const diaperProductVisibilitySchema = z.object({
	diaperProductId: z.string().min(1),
	hidden: requiredBooleanField,
	profileId: z.string().min(1),
});

export type DiaperProductVisibility = z.infer<
	typeof diaperProductVisibilitySchema
>;
