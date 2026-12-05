'use client';

import type {
	DiaperProduct,
	DiaperProductFormData,
	DiaperProductFormValues,
} from '@/types/diaper';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { PRODUCT_COLORS } from '@/constants/colors';
import { useEntityForm } from '@/hooks/use-entity-form';
import { diaperProductFormToDataSchema } from '@/types/diaper';

interface ProductFormProps {
	initialData?: Partial<DiaperProduct>;
	onCancel: () => void;
	onSave: (data: DiaperProduct) => void;
}

function getDefaultValues(
	initialData: Partial<DiaperProduct> | undefined,
): DiaperProductFormValues {
	return {
		color: initialData?.color ?? '',
		costPerDiaper: initialData?.costPerDiaper?.toString() ?? '',
		isReusable: initialData?.isReusable ?? false,
		name: initialData?.name ?? '',
		notes: initialData?.notes ?? '',
		upfrontCost: initialData?.upfrontCost?.toString() ?? '',
	};
}

export default function ProductForm({
	initialData,
	onCancel,
	onSave,
}: ProductFormProps) {
	const defaultValues = useMemo(
		() => getDefaultValues(initialData),
		[initialData],
	);

	const {
		formState: { isValid },
		handleSubmit,
		register,
		setValue,
		watch,
	} = useEntityForm<DiaperProductFormValues, undefined, DiaperProductFormData>(
		diaperProductFormToDataSchema,
		defaultValues,
	);

	const isReusable = watch('isReusable');

	const handleSave = (parsedValues: DiaperProductFormData) => {
		onSave({
			...(initialData as DiaperProduct),
			color:
				parsedValues.color ||
				PRODUCT_COLORS[Math.floor(Math.random() * PRODUCT_COLORS.length)],
			// Disposable costs come from logged purchases.
			costPerDiaper: parsedValues.isReusable
				? parsedValues.costPerDiaper
				: undefined,
			id: initialData?.id ?? nanoid(),
			isReusable: parsedValues.isReusable,
			name: parsedValues.name,
			notes: parsedValues.notes,
			upfrontCost: parsedValues.upfrontCost,
		});
	};

	return (
		<form className="space-y-4 pt-4" onSubmit={handleSubmit(handleSave)}>
			<div className="space-y-2">
				<Label htmlFor="product-name">
					<fbt desc="Label for product name input">Product Name</fbt>
				</Label>
				<Input
					id="product-name"
					placeholder={fbs(
						'e.g. Pampers Size 1',
						'Placeholder for product name',
					)}
					required
					{...register('name')}
				/>
			</div>

			<div className="flex items-center space-x-2">
				<Switch
					checked={isReusable}
					id="product-reusable"
					onCheckedChange={(checked) => {
						setValue('isReusable', checked, {
							shouldDirty: true,
							shouldValidate: true,
						});
						if (!checked) {
							setValue('costPerDiaper', '', { shouldValidate: true });
							setValue('upfrontCost', '', { shouldValidate: true });
						}
					}}
				/>
				<Label htmlFor="product-reusable">
					<fbt desc="Label for reusable diaper switch">Reusable Diaper</fbt>
				</Label>
			</div>

			{isReusable && (
				<div className="space-y-2">
					<Label htmlFor="product-cost">
						<fbt desc="Label for cost per diaper input">Cost per Diaper</fbt>
					</Label>
					<Input
						id="product-cost"
						placeholder="0.00"
						step="0.01"
						type="number"
						{...register('costPerDiaper')}
					/>
				</div>
			)}

			{isReusable && (
				<div className="space-y-2">
					<Label htmlFor="product-upfront-cost">
						<fbt desc="Label for reusable diaper upfront cost input">
							Upfront Cost
						</fbt>
					</Label>
					<Input
						id="product-upfront-cost"
						min="0"
						placeholder="0.00"
						step="0.01"
						type="number"
						{...register('upfrontCost')}
					/>
				</div>
			)}

			<div className="space-y-2">
				<Label htmlFor="product-notes">
					<fbt desc="Label for notes input">Notes (optional)</fbt>
				</Label>
				<Textarea
					id="product-notes"
					placeholder={fbs(
						'e.g. skin compatibility, fit, etc.',
						'Placeholder for product notes',
					)}
					rows={3}
					{...register('notes')}
				/>
			</div>

			<div className="flex justify-end gap-2 pt-2">
				<Button onClick={onCancel} type="button" variant="outline">
					<fbt common>Cancel</fbt>
				</Button>
				<Button disabled={!isValid} type="submit">
					<fbt common>Save</fbt>
				</Button>
			</div>
		</form>
	);
}
