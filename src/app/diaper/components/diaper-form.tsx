import type { ReactNode } from 'react';
import type {
	DiaperChange,
	DiaperFormData,
	DiaperFormValues,
} from '@/types/diaper';
import type { CareDraftChild } from './care-draft-child';
import type { MatrixField } from './diaper-contents-matrix';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAutomaticLocation } from '@/hooks/use-automatic-location';
import { useGetLatestDiaperChangeForProfile } from '@/hooks/use-diaper-changes';
import { useEntityForm } from '@/hooks/use-entity-form';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { diaperFormToDataSchema } from '@/types/diaper';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';
import {
	celsiusToFahrenheit,
	fahrenheitToCelsius,
} from '@/utils/unit-conversions';
import { isAbnormalTemperature } from '../utils/is-abnormal-temperature';
import {
	CARE_DIALOG_CONTENT,
	CareDraftChildField,
	CareDraftRecipient,
	CareDraftSaveError,
} from './care-draft-child';
import { DiaperContentsMatrix } from './diaper-contents-matrix';
import { DiaperProductSelect } from './diaper-product-select';

interface DiaperFormBaseProps {
	draft?: CareDraftChild;
	onClose: () => void;
	onSave: (change: DiaperChange) => void | boolean;
	title: ReactNode;
}

export interface AddDiaperProps extends DiaperFormBaseProps {
	presetDiaperProductId?: string;
	presetType?: 'urine' | 'stool' | undefined;
}

export interface EditDiaperProps extends DiaperFormBaseProps {
	change: DiaperChange;
}

type DiaperFormProps = AddDiaperProps | EditDiaperProps;

function getDefaultValues(
	change: DiaperChange | undefined,
	presetDiaperProductId: string | undefined,
	presetType: 'stool' | 'urine' | undefined,
): DiaperFormValues {
	return {
		containsStool: change?.containsStool ?? presetType === 'stool',
		containsUrine:
			change?.containsUrine ??
			(presetType === undefined ||
				presetType === 'urine' ||
				presetType === 'stool'),
		date: dateToDateInputValue(change?.timestamp ?? new Date()),
		diaperProductId: change?.diaperProductId ?? presetDiaperProductId ?? '',
		leakage: change?.leakage ?? false,
		locationLatitude: change?.locationLatitude?.toString() ?? '',
		locationLongitude: change?.locationLongitude?.toString() ?? '',
		notes: change?.notes ?? '',
		pottyStool: change?.pottyStool ?? false,
		pottyUrine: change?.pottyUrine ?? false,
		temperature: change?.temperature?.toString() ?? '',
		time: dateToTimeInputValue(change?.timestamp ?? new Date()),
	};
}

export default function DiaperForm(props: AddDiaperProps): ReactNode;
export default function DiaperForm(props: EditDiaperProps): ReactNode;
export default function DiaperForm({
	draft,
	onClose,
	onSave,
	title,
	...props
}: DiaperFormProps) {
	const [unitSystem] = useUnitSystem();
	const isImperial = unitSystem === 'imperial';

	const [saveFailed, setSaveFailed] = useState(false);
	const getLatestForProfile = useGetLatestDiaperChangeForProfile();
	const change = 'change' in props ? props.change : undefined;
	const { resolveLocation } = useAutomaticLocation({ enabled: !change });

	const presetDiaperProductId =
		'presetDiaperProductId' in props ? props.presetDiaperProductId : undefined;
	const presetType = 'presetType' in props ? props.presetType : undefined;

	const defaultValues = useMemo(() => {
		const values = getDefaultValues(change, presetDiaperProductId, presetType);
		if (isImperial && values.temperature) {
			const celsius = Number.parseFloat(values.temperature);
			if (!Number.isNaN(celsius)) {
				values.temperature = celsiusToFahrenheit(celsius).toFixed(1);
			}
		}
		return values;
	}, [change, presetDiaperProductId, presetType, isImperial]);

	const form = useEntityForm<DiaperFormValues, undefined, DiaperFormData>(
		diaperFormToDataSchema,
		defaultValues,
		{ retainDraft: !!draft },
	);

	const { formState, register, setValue, watch } = form;

	const containsUrine = watch('containsUrine');
	const containsStool = watch('containsStool');
	const pottyUrine = watch('pottyUrine');
	const pottyStool = watch('pottyStool');
	const hasLeakage = watch('leakage');
	const diaperProductId = watch('diaperProductId') ?? '';
	const temperature = watch('temperature');

	const isTemperatureAbnormal = Boolean(
		temperature &&
		isAbnormalTemperature(
			isImperial
				? fahrenheitToCelsius(Number.parseFloat(temperature))
				: Number.parseFloat(temperature),
		),
	);

	const handleSave = async (parsedValues: DiaperFormData) => {
		let temperature = parsedValues.temperature;
		if (isImperial && temperature != null) {
			temperature = Math.round(fahrenheitToCelsius(temperature) * 10) / 10;
		}

		const { latitude, longitude } = await resolveLocation(
			parsedValues.locationLatitude ?? change?.locationLatitude,
			parsedValues.locationLongitude ?? change?.locationLongitude,
			parsedValues.timestamp,
		);

		const updatedChange: DiaperChange = {
			...change,
			containsStool: parsedValues.containsStool,
			containsUrine: parsedValues.containsUrine,
			diaperProductId: parsedValues.diaperProductId,
			id: change?.id || nanoid(),
			leakage: parsedValues.leakage,
			locationLatitude: latitude,
			locationLongitude: longitude,
			notes: parsedValues.notes,
			pottyStool: parsedValues.pottyStool,
			pottyUrine: parsedValues.pottyUrine,
			temperature,
			timestamp: parsedValues.timestamp,
		};

		if (onSave(updatedChange) === false) {
			setSaveFailed(true);
			return;
		}
		onClose();
	};

	return (
		<>
			<EntityFormDialog
				contentClassName={draft && CARE_DIALOG_CONTENT}
				footer={
					draft && (
						<div className="mt-4 flex flex-wrap justify-end gap-2">
							<Button
								className="min-h-11"
								onClick={onClose}
								type="button"
								variant="outline"
							>
								<fbt common>Cancel</fbt>
							</Button>
							<Button
								className="min-h-11"
								data-testid="save-button"
								disabled={formState.isSubmitting}
								type="submit"
							>
								<CareDraftRecipient draft={draft} />
							</Button>
						</div>
					)
				}
				form={form}
				onClose={onClose}
				onSave={handleSave}
				title={title}
			>
				<div className="grid gap-4 py-2">
					{draft && (
						<CareDraftChildField
							disabled={formState.isSubmitting}
							draft={draft}
							onChange={
								draft.onChange &&
								((id) => {
									if (id === draft.id) return;
									setValue(
										'diaperProductId',
										(id === draft.originalId
											? change?.diaperProductId
											: getLatestForProfile(id)?.diaperProductId) ?? '',
										{ shouldValidate: true },
									);
									setSaveFailed(false);
									draft.onChange?.(id);
								})
							}
						/>
					)}
					<DiaperContentsMatrix
						containsStool={containsStool}
						containsUrine={containsUrine}
						leakage={hasLeakage}
						onLeakageChange={(checked) => {
							setValue('leakage', checked, { shouldValidate: true });
						}}
						onToggle={(field: MatrixField) => {
							const currentValues = {
								containsStool,
								containsUrine,
								pottyStool,
								pottyUrine,
							};
							setValue(field, !currentValues[field], {
								shouldValidate: true,
							});
						}}
						pottyStool={pottyStool}
						pottyUrine={pottyUrine}
					/>

					<DateTimeInputs
						dateField="date"
						errors={formState.errors}
						register={register}
						timeField="time"
					/>

					<DiaperProductSelect
						currentProductId={
							!draft || draft.id === draft.originalId
								? change?.diaperProductId
								: undefined
						}
						onChange={(val) => {
							setValue('diaperProductId', val, { shouldValidate: true });
						}}
						preview={!!draft}
						profileId={draft?.id}
						value={diaperProductId}
					/>

					<div className="space-y-2">
						<Label htmlFor="edit-temperature">
							{isImperial ? (
								<fbt desc="Label on an input to specify the body temperature in degree Fahrenheit">
									Temperature (°F)
								</fbt>
							) : (
								<fbt desc="Label on an input to specificy the body temperature in degree Celsius">
									Temperature (°C)
								</fbt>
							)}
						</Label>
						<Input
							className={isTemperatureAbnormal ? 'border-red-500' : ''}
							id="edit-temperature"
							placeholder={
								isImperial
									? fbs(
											'e.g. 99.0',
											'Placeholder text for an input to set the body temperature in degree Fahrenheit',
										)
									: fbs(
											'e.g. 37.2',
											'Placeholder text for an input to set the body temperature in degree Celsius',
										)
							}
							step="0.1"
							type="number"
							{...register('temperature')}
						/>
						{isTemperatureAbnormal && (
							<p className="text-xs text-red-500 mt-1">
								{isImperial ? (
									<fbt desc="A warning that the temperature is outside the normal range (Fahrenheit)">
										Warning: Temperature outside normal range (97.7°F - 99.5°F)
									</fbt>
								) : (
									<fbt desc="A warning that the temperature is outside the normal range">
										Warning: Temperature outside normal range (36.5°C - 37.5°C)
									</fbt>
								)}
							</p>
						)}
					</div>

					<div className="space-y-2">
						<Label htmlFor="edit-notes">
							<fbt desc="Label for a textbox to note any notes">Notes</fbt>
						</Label>
						<Textarea
							id="edit-notes"
							placeholder={fbs(
								'e.g. redness, rash, etc.',
								'Placeholder text for a textbox to note any notes',
							)}
							{...register('notes')}
						/>
					</div>
					{saveFailed && <CareDraftSaveError />}
				</div>
			</EntityFormDialog>
		</>
	);
}
