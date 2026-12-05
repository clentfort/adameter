'use client';

import type { ReactNode } from 'react';
import type {
	DiaperPurchase,
	DiaperPurchaseFormData,
	DiaperPurchaseFormValues,
} from '@/types/diaper-purchase';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useEntityForm } from '@/hooks/use-entity-form';
import { diaperPurchaseFormToDataSchema } from '@/types/diaper-purchase';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';

interface DiaperPurchaseFormProps {
	initialData?: DiaperPurchase;
	onCancel: () => void;
	onSave: (purchase: DiaperPurchase) => void;
	/** Rendered above the purchase fields, e.g. to pick the product. */
	productField?: ReactNode;
	/** Saving is disabled until a product is set. */
	productId: string | undefined;
}

function getDefaultValues(
	initialData: DiaperPurchase | undefined,
): DiaperPurchaseFormValues {
	return {
		diaperCount: initialData?.diaperCount.toString() ?? '',
		notes: initialData?.notes ?? '',
		purchaseDate: initialData?.purchaseDate ?? dateToDateInputValue(new Date()),
		totalPrice: initialData?.totalPrice.toString() ?? '',
	};
}

export default function DiaperPurchaseForm({
	initialData,
	onCancel,
	onSave,
	productField,
	productId,
}: DiaperPurchaseFormProps) {
	const defaultValues = useMemo(
		() => getDefaultValues(initialData),
		[initialData],
	);

	const {
		formState: { isValid },
		handleSubmit,
		register,
	} = useEntityForm<
		DiaperPurchaseFormValues,
		undefined,
		DiaperPurchaseFormData
	>(diaperPurchaseFormToDataSchema, defaultValues);

	const handleSave = (parsedValues: DiaperPurchaseFormData) => {
		if (!productId) return;

		onSave({
			...initialData,
			...parsedValues,
			diaperProductId: productId,
			id: initialData?.id ?? nanoid(),
			// Editing an estimated purchase turns it into a confirmed one.
			isEstimated: undefined,
		});
	};

	return (
		<form className="space-y-4 pt-4" onSubmit={handleSubmit(handleSave)}>
			{productField}

			<div className="space-y-2">
				<Label htmlFor="purchase-date">
					<fbt desc="Label for diaper purchase date input">Purchase Date</fbt>
				</Label>
				<Input
					id="purchase-date"
					required
					type="date"
					{...register('purchaseDate')}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="purchase-diaper-count">
					<fbt desc="Label for number of diapers bought in a purchase">
						Number of Diapers
					</fbt>
				</Label>
				<Input
					id="purchase-diaper-count"
					inputMode="numeric"
					min="1"
					placeholder={fbs('e.g. 132', 'Placeholder for diaper count input')}
					required
					step="1"
					type="number"
					{...register('diaperCount')}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="purchase-total-price">
					<fbt desc="Label for total price paid for a diaper purchase">
						Total Price
					</fbt>
				</Label>
				<Input
					id="purchase-total-price"
					inputMode="decimal"
					min="0"
					placeholder="0.00"
					required
					step="0.01"
					type="number"
					{...register('totalPrice')}
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor="purchase-notes">
					<fbt desc="Label for notes input">Notes (optional)</fbt>
				</Label>
				<Textarea
					id="purchase-notes"
					placeholder={fbs(
						'e.g. on sale, size 4',
						'Placeholder for diaper purchase notes',
					)}
					rows={2}
					{...register('notes')}
				/>
			</div>

			<div className="flex justify-end gap-2 pt-2">
				<Button onClick={onCancel} type="button" variant="outline">
					<fbt common>Cancel</fbt>
				</Button>
				<Button disabled={!isValid || !productId} type="submit">
					<fbt common>Save</fbt>
				</Button>
			</div>
		</form>
	);
}
