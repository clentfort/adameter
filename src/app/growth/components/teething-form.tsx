import type { UseFormReturn } from 'react-hook-form';
import type {
	TeethingFormData,
	TeethingFormValues,
	ToothDraft,
} from '@/types/teething';
import { fbs, fbt } from 'fbtee';
import { useMemo, useState } from 'react';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useEntityForm } from '@/hooks/use-entity-form';
import { teethingFormToDataSchema } from '@/types/teething';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { clearToothEruption, getToothName } from '../utils/teething';
import GrowthSaveFailure from './growth-save-failure';

type ToothForm = UseFormReturn<TeethingFormValues, undefined, TeethingFormData>;

interface TeethingFormProps {
	onClose: () => void;
	onSave: (tooth: ToothDraft) => boolean | void;
	tooth: ToothDraft;
}

function getDefaultValues(tooth: ToothDraft): TeethingFormValues {
	return {
		date: dateToDateInputValue(tooth.date ? new Date(tooth.date) : new Date()),
		notes: tooth.notes ?? '',
	};
}

export function useToothForm(tooth: ToothDraft, retainDraft = false) {
	const defaultValues = useMemo(() => getDefaultValues(tooth), [tooth]);

	return useEntityForm<TeethingFormValues, undefined, TeethingFormData>(
		teethingFormToDataSchema,
		defaultValues,
		{ retainDraft },
	);
}

export function ToothFormTitle({ toothId }: { toothId: number }) {
	return (
		<fbt desc="Edit teething progress title">
			Edit Teething:{' '}
			<fbt:param name="toothName">{getToothName(toothId)}</fbt:param> (
			<fbt:param name="fdi">{toothId}</fbt:param>)
		</fbt>
	);
}

export function ToothFormFields({
	form,
	showErrors,
}: {
	form: ToothForm;
	showErrors?: boolean;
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
				dateLabel={<fbt desc="Date of eruption">Eruption Date</fbt>}
				errors={showErrors ? errors : undefined}
				register={register}
			/>

			<div className="space-y-2">
				<Label htmlFor="notes">
					<fbt common>Notes</fbt>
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

export default function TeethingForm({
	onClose,
	onSave,
	tooth,
}: TeethingFormProps) {
	const [saveFailed, setSaveFailed] = useState(false);
	const form = useToothForm(tooth);

	const save = (nextTooth: ToothDraft) => {
		if (onSave(nextTooth) === false) setSaveFailed(true);
		else onClose();
	};

	return (
		<EntityFormDialog
			footer={
				<div className="flex justify-between w-full mt-6">
					<Button
						onClick={() => save(clearToothEruption(tooth))}
						type="button"
						variant="outline"
					>
						<fbt desc="Clear teething data">Clear</fbt>
					</Button>
					<Button data-testid="save-button" type="submit">
						<fbt common>Save</fbt>
					</Button>
				</div>
			}
			form={form}
			onClose={onClose}
			onSave={(values) =>
				save({ ...tooth, date: values.date, notes: values.notes })
			}
			title={<ToothFormTitle toothId={tooth.toothId} />}
		>
			<div className="py-4">
				<ToothFormFields form={form} />
			</div>
			{saveFailed && <GrowthSaveFailure />}
		</EntityFormDialog>
	);
}
