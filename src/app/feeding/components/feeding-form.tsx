import type { ReactNode } from 'react';
import type {
	BottleContents,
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
import { useLastBottleContents } from '@/hooks/use-feeding-sessions';
import {
	feedingSessionFormToDataSchema,
	getFeedingDurationInSeconds,
} from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import BottleContentsPicker from './bottle-contents-picker';

interface FeedingFormProps {
	defaultType?: FeedingSession['type']; // For new entries.
	feeding?: FeedingSession;
	onClose: () => void;
	onSave: (session: FeedingSession) => void;
	title: ReactNode;
}

const SAVE_BUTTON_CLASS_NAMES = {
	bottle: 'bg-bottle hover:bg-bottle-dark',
	left: 'bg-left-breast hover:bg-left-breast-dark',
	right: 'bg-right-breast hover:bg-right-breast-dark',
} as const;

function getDefaultValues(
	feeding: FeedingSession | undefined,
	defaultType: FeedingSession['type'],
	defaultContents: BottleContents,
	amountToInput: (ml: number | undefined) => string,
): FeedingFormValues {
	const bottle = feeding && feeding.type === 'bottle' ? feeding : undefined;

	return {
		amount: bottle ? amountToInput(bottle.amount) : '',
		breast: feeding && feeding.type === 'breast' ? feeding.breast : 'left',
		contents: bottle ? bottle.contents : defaultContents,
		date: dateToDateInputValue(feeding?.startTime ?? new Date()),
		duration: feeding
			? Math.round(getFeedingDurationInSeconds(feeding) / 60).toString()
			: '',
		locationLatitude: feeding?.locationLatitude?.toString() ?? '',
		locationLongitude: feeding?.locationLongitude?.toString() ?? '',
		notes: feeding?.notes ?? '',
		time: dateToTimeInputValue(feeding?.startTime ?? new Date()),
		type: feeding ? feeding.type : defaultType,
	};
}

export default function FeedingForm({
	defaultType = 'breast',
	feeding,
	onClose,
	onSave,
	title,
}: FeedingFormProps) {
	const lastBottleContents = useLastBottleContents();
	const bottleAmount = useBottleAmount();
	const defaultValues = useMemo(
		() =>
			getDefaultValues(
				feeding,
				defaultType,
				lastBottleContents,
				bottleAmount.toInput,
			),
		[bottleAmount, defaultType, feeding, lastBottleContents],
	);
	const { resolveLocation } = useAutomaticLocation({ enabled: !feeding });

	const form = useEntityForm<
		FeedingFormValues,
		undefined,
		FeedingSessionFormData
	>(feedingSessionFormToDataSchema, defaultValues);

	const { formState, register, setValue, watch } = form;

	const breast = watch('breast');
	const contents = watch('contents');
	const isBottle = watch('type') === 'bottle';
	const kind = isBottle ? 'bottle' : breast;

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

		// The type of a saved entry can't be changed here.
		if (parsedValues.type === 'bottle') {
			onSave({
				...(feeding && feeding.type === 'bottle' ? feeding : undefined),
				...timing,
				amount: bottleAmount.fromInput(parsedValues.amount),
				contents: parsedValues.contents,
				id: feeding ? feeding.id : nanoid(),
				type: 'bottle',
			});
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
						className={SAVE_BUTTON_CLASS_NAMES[kind]}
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
				{(!feeding || feeding.type === 'breast') && (
					<div className="space-y-2">
						<Label>
							{feeding ? (
								<fbt desc="Label for a radio group that allows the user to select which breat was used to feed">
									Breast
								</fbt>
							) : (
								<fbt desc="Label for a radio group to choose how a baby was fed: with the left breast, the right breast or a bottle">
									Fed with
								</fbt>
							)}
						</Label>
						<RadioGroup
							className="flex flex-wrap gap-4"
							onValueChange={(value) => {
								if (value === 'bottle') {
									setValue('type', 'bottle', { shouldValidate: true });
									return;
								}
								setValue('type', 'breast', { shouldValidate: true });
								setValue('breast', value as 'left' | 'right', {
									shouldValidate: true,
								});
							}}
							value={kind}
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
							{!feeding && (
								<div className="flex items-center space-x-2">
									<RadioGroupItem
										className="text-bottle border-bottle"
										data-testid="bottle-radio"
										id="edit-bottle"
										value="bottle"
									/>
									<Label className="text-bottle-dark" htmlFor="edit-bottle">
										<fbt desc="Label for a radio button that indicates a bottle was used to feed">
											Bottle
										</fbt>
									</Label>
								</div>
							)}
						</RadioGroup>
					</div>
				)}

				{isBottle && (
					<>
						<div className="space-y-2">
							<Label>
								<fbt desc="Label for choosing what a bottle contained, the choice is optional">
									What was in it? (optional)
								</fbt>
							</Label>
							<BottleContentsPicker
								onChange={(value) =>
									setValue('contents', value, { shouldValidate: true })
								}
								value={contents}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="edit-amount">
								{bottleAmount.isImperial ? (
									<fbt desc="Label for an optional input of how much a baby drank from a bottle in fluid ounces">
										Amount drunk in fl oz (optional)
									</fbt>
								) : (
									<fbt desc="Label for an optional input of how much a baby drank from a bottle in millilitres">
										Amount drunk in ml (optional)
									</fbt>
								)}
							</Label>
							<Input
								id="edit-amount"
								inputMode="decimal"
								min="0"
								step={bottleAmount.isImperial ? '0.1' : '1'}
								type="number"
								{...register('amount')}
							/>
						</div>
					</>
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
