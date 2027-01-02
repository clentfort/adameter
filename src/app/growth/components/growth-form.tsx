import type { ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type {
	GrowthFormData,
	GrowthFormValues,
	GrowthMeasurement,
} from '@/types/growth';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useEntityForm } from '@/hooks/use-entity-form';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { growthFormToDataSchema } from '@/types/growth';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { toDisplayValues, toMetric } from '../utils/growth-units';
import GrowthSaveFailure from './growth-save-failure';

interface EditGrowthFormProps {
	measurement: GrowthMeasurement;
	onClose: () => void;
	onSave: (measurement: GrowthMeasurement) => boolean | void;
	title: ReactNode;
}

interface AddGrowthFormProps {
	onClose: () => void;
	onSave: (measurement: GrowthMeasurement) => boolean | void;
	title: ReactNode;
}

type MeasurementFormProps = EditGrowthFormProps | AddGrowthFormProps;
type GrowthForm = UseFormReturn<GrowthFormValues, undefined, GrowthFormData>;

function getDefaultValues(
	measurement: GrowthMeasurement | undefined,
): GrowthFormValues {
	return {
		date: dateToDateInputValue(measurement?.date ?? new Date()),
		headCircumference: measurement?.headCircumference?.toString() ?? '',
		height: measurement?.height?.toString() ?? '',
		notes: measurement?.notes ?? '',
		weight: measurement?.weight?.toString() ?? '',
	};
}

export function useGrowthForm(
	measurement: GrowthMeasurement | undefined,
	retainDraft = false,
) {
	const [unitSystem] = useUnitSystem();
	const [draftUnitSystem] = useState(unitSystem);
	const isImperial =
		(retainDraft ? draftUnitSystem : unitSystem) === 'imperial';

	const defaultValues = useMemo(() => {
		const values = getDefaultValues(measurement);
		return toDisplayValues(values, isImperial);
	}, [measurement, isImperial]);

	const form = useEntityForm<GrowthFormValues, undefined, GrowthFormData>(
		growthFormToDataSchema,
		defaultValues,
		{ retainDraft },
	);

	const getMeasurement = (parsedValues: GrowthFormData): GrowthMeasurement => {
		const metricData = toMetric(parsedValues, isImperial);

		return {
			...measurement,
			date: metricData.date,
			headCircumference: metricData.headCircumference,
			height: metricData.height,
			id: measurement?.id || nanoid(),
			notes: metricData.notes,
			weight: metricData.weight,
		};
	};

	return { form, getMeasurement, isImperial };
}

export function GrowthFormFields({
	form,
	isImperial,
}: {
	form: GrowthForm;
	isImperial: boolean;
}) {
	const {
		formState: { errors },
		register,
	} = form;

	return (
		<div className="grid gap-4">
			<DateTimeInputs
				dateField="date"
				dateId="date"
				errors={errors}
				register={register}
			/>

			<div className="grid grid-cols-1 gap-4">
				<div className="space-y-2">
					<Label htmlFor="weight">
						{isImperial ? (
							<fbt desc="Label for a body weight input in pounds">
								Weight (lbs)
							</fbt>
						) : (
							<fbt desc="Label for a body weight input in grams">
								Weight (g)
							</fbt>
						)}
					</Label>
					<Input
						id="weight"
						placeholder={
							isImperial
								? fbs('e.g. 7.7', 'Placeholder for a weight input in pounds')
								: fbs('e.g. 3500', 'Placeholder for a weight input in grams')
						}
						step={isImperial ? '0.1' : undefined}
						type="number"
						{...register('weight')}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="height">
						{isImperial ? (
							<fbt desc="Label for a body height input in inches">
								Height (in)
							</fbt>
						) : (
							<fbt desc="Label for a body height input in centimeters">
								Height (cm)
							</fbt>
						)}
					</Label>
					<Input
						id="height"
						placeholder={
							isImperial
								? fbs('e.g. 19.7', 'Placeholder for a height input in inches')
								: fbs(
										'e.g. 50',
										'Placeholder for a height input in centimeters',
									)
						}
						step="0.1"
						type="number"
						{...register('height')}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="headCircumference">
						{isImperial ? (
							<fbt desc="Label for a head circumference input in inches">
								Head Circumference (in)
							</fbt>
						) : (
							<fbt desc="Label for a head circumference input in centimeters">
								Head Circumference (cm)
							</fbt>
						)}
					</Label>
					<Input
						id="headCircumference"
						placeholder={
							isImperial
								? fbs(
										'e.g. 13.8',
										'Placeholder for a head circumference input in inches',
									)
								: fbs(
										'e.g. 35',
										'Placeholder for a head circumference input in centimeters',
									)
						}
						step="0.1"
						type="number"
						{...register('headCircumference')}
					/>
				</div>
			</div>

			{errors.weight && (
				<div className="text-sm text-red-500">
					{errors.weight.message === 'AT_LEAST_ONE_REQUIRED' ? (
						<fbt desc="Message shown when no weight, height, or head circumference is provided. At least one is required">
							Please enter at least a weight, height, or head circumference.
						</fbt>
					) : (
						errors.weight.message
					)}
				</div>
			)}

			{errors.height && errors.height.message !== 'AT_LEAST_ONE_REQUIRED' && (
				<div className="text-sm text-red-500">{errors.height.message}</div>
			)}

			{errors.headCircumference &&
				errors.headCircumference.message !== 'AT_LEAST_ONE_REQUIRED' && (
					<div className="text-sm text-red-500">
						{errors.headCircumference.message}
					</div>
				)}

			<div className="space-y-2">
				<Label htmlFor="notes">
					<fbt desc="Label for an optional notes textarea">
						Notes (optional)
					</fbt>
				</Label>
				<Textarea
					id="notes"
					placeholder={fbs(
						'Additional information',
						'Placeholder for a text input for notes',
					)}
					rows={3}
					{...register('notes')}
				/>
			</div>
		</div>
	);
}

export default function MeasurementForm({
	onClose,
	onSave,
	title,
	...props
}: MeasurementFormProps) {
	const [saveFailed, setSaveFailed] = useState(false);
	const { form, getMeasurement, isImperial } = useGrowthForm(
		'measurement' in props ? props.measurement : undefined,
	);

	return (
		<EntityFormDialog
			form={form}
			onClose={onClose}
			onSave={(values) => {
				if (onSave(getMeasurement(values)) === false) setSaveFailed(true);
				else onClose();
			}}
			title={title}
		>
			<div className="py-4">
				<GrowthFormFields form={form} isImperial={isImperial} />
			</div>
			{saveFailed && <GrowthSaveFailure />}
		</EntityFormDialog>
	);
}
