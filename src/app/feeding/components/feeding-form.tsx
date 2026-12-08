import type { ReactNode } from 'react';
import type {
	FeedingFormValues,
	FeedingSession,
	FeedingSessionFormData,
} from '@/types/feeding';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo } from 'react';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useAutomaticLocation } from '@/hooks/use-automatic-location';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	feedingSessionFormToDataSchema,
	getFeedingDurationInSeconds,
} from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';

interface FeedingFormProps {
	feeding?: FeedingSession;
	onClose: () => void;
	onSave: (session: FeedingSession) => void;
	title: ReactNode;
}

const BREAST_BUTTON_CLASS_NAMES = {
	left: 'bg-left-breast hover:bg-left-breast-dark',
	right: 'bg-right-breast hover:bg-right-breast-dark',
} as const;

function getDefaultValues(
	feeding: FeedingSession | undefined,
): FeedingFormValues {
	return {
		breast: feeding && feeding.type === 'breast' ? feeding.breast : 'left',
		date: dateToDateInputValue(feeding?.startTime ?? new Date()),
		duration: feeding
			? Math.round(getFeedingDurationInSeconds(feeding) / 60).toString()
			: '',
		locationLatitude: feeding?.locationLatitude?.toString() ?? '',
		locationLongitude: feeding?.locationLongitude?.toString() ?? '',
		notes: feeding?.notes ?? '',
		time: dateToTimeInputValue(feeding?.startTime ?? new Date()),
	};
}

export default function FeedingForm({
	feeding,
	onClose,
	onSave,
	title,
}: FeedingFormProps) {
	const defaultValues = useMemo(() => getDefaultValues(feeding), [feeding]);
	const { resolveLocation } = useAutomaticLocation({ enabled: !feeding });

	const form = useEntityForm<
		FeedingFormValues,
		undefined,
		FeedingSessionFormData
	>(feedingSessionFormToDataSchema, defaultValues);

	const { formState, register, setValue, watch } = form;

	const breast = watch('breast');
	const isBottle = feeding !== undefined && feeding.type === 'bottle';

	const handleSave = async (parsedValues: FeedingSessionFormData) => {
		const { latitude, longitude } = await resolveLocation(
			parsedValues.locationLatitude ?? feeding?.locationLatitude,
			parsedValues.locationLongitude ?? feeding?.locationLongitude,
			parsedValues.startTime,
		);

		const timing = {
			endTime: parsedValues.endTime,
			locationLatitude: latitude,
			locationLongitude: longitude,
			notes: parsedValues.notes,
			startTime: parsedValues.startTime,
		};

		// The type of an entry can't be changed here, so bottles keep theirs.
		if (feeding && feeding.type === 'bottle') {
			onSave({ ...feeding, ...timing });
		} else {
			onSave({
				...feeding,
				...timing,
				breast: parsedValues.breast,
				id: feeding?.id ?? nanoid(),
				type: 'breast',
			});
		}
		onClose();
	};

	return (
		<EntityFormDialog
			footer={
				<div className="flex justify-end gap-2 mt-6">
					<Button onClick={onClose} type="button" variant="outline">
						<fbt common>Cancel</fbt>
					</Button>
					<Button
						className={isBottle ? undefined : BREAST_BUTTON_CLASS_NAMES[breast]}
						data-testid="save-button"
						disabled={formState.isSubmitting}
						type="submit"
					>
						<fbt common>Save</fbt>
					</Button>
				</div>
			}
			form={form}
			onClose={onClose}
			onSave={handleSave}
			title={title}
		>
			<div className="grid gap-4 py-4">
				{!isBottle && (
					<div className="space-y-2">
						<Label>
							<fbt desc="Label for a radio group that allows the user to select which breat was used to feed">
								Breast
							</fbt>
						</Label>
						<RadioGroup
							className="flex gap-4"
							onValueChange={(value) => {
								setValue('breast', value as 'left' | 'right', {
									shouldValidate: true,
								});
							}}
							value={breast}
						>
							<div className="flex items-center space-x-2">
								<RadioGroupItem
									className="text-left-breast border-left-breast"
									data-testid="left-breast-radio"
									id="edit-left"
									value="left"
								/>
								<Label className="text-left-breast-dark" htmlFor="edit-left">
									<fbt desc="Label for a radio button that indicates the left breast was used to feed">
										Left Breast
									</fbt>
								</Label>
							</div>
							<div className="flex items-center space-x-2">
								<RadioGroupItem
									className="text-right-breast border-right-breast"
									data-testid="right-breast-radio"
									id="edit-right"
									value="right"
								/>
								<Label className="text-right-breast-dark" htmlFor="edit-right">
									<fbt desc="Label for a radio button that indicates the right breast was used to feed">
										Right Breast
									</fbt>
								</Label>
							</div>
						</RadioGroup>
					</div>
				)}

				<DateTimeInputs
					dateField="date"
					dateLabel={<fbt desc="Label for a date input">Date</fbt>}
					errors={formState.errors}
					register={register}
					timeField="time"
					timeLabel={
						<fbt desc="Label for a time input that sets the starting time of a feeding session">
							Start Time
						</fbt>
					}
				/>

				<div className="space-y-2">
					<Label htmlFor="edit-duration">
						<fbt desc="Label for a number input that sets the duration of a feeding session in minutes">
							Duration (minutes)
						</fbt>
					</Label>
					<Input
						id="edit-duration"
						min="0"
						type="number"
						{...register('duration')}
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="edit-notes">
						<fbt desc="Label for a textbox to note any notes">Notes</fbt>
					</Label>
					<Textarea
						id="edit-notes"
						placeholder={fbs(
							'e.g. good latch, sleepy, etc.',
							'Placeholder text for a textbox to note any notes during feeding',
						)}
						{...register('notes')}
					/>
				</div>
			</div>
		</EntityFormDialog>
	);
}
