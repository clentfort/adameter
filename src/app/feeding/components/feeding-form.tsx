import type { ReactNode } from 'react';
import type { CareDraftChild } from '@/app/diaper/components/care-draft-child';
import type {
	BottleContents,
	FeedingFormValues,
	FeedingSession,
	FeedingSessionFormData,
} from '@/types/feeding';
import { fbs } from 'fbtee';
import { nanoid } from 'nanoid';
import { useMemo, useState } from 'react';
import {
	CARE_DIALOG_CONTENT,
	CareDraftChildField,
	CareDraftRecipient,
	CareDraftSaveError,
} from '@/app/diaper/components/care-draft-child';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAutomaticLocation } from '@/hooks/use-automatic-location';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	useGetLatestFeedingSessionForProfile,
	useLastBottleContents,
} from '@/hooks/use-feeding-sessions';
import { feedingSessionFormToDataSchema } from '@/types/feeding';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import BottleFields, { isPickableBottleContents } from './bottle-fields';
import {
	sessionDefaults,
	SessionFields,
	SessionFooter,
} from './session-fields';

interface FeedingFormProps {
	defaultType?: FeedingSession['type']; // For new entries.
	draft?: CareDraftChild;
	feeding?: FeedingSession;
	header?: ReactNode; // Shown above the fields.
	onClose: () => void;
	onSave: (session: FeedingSession) => void | boolean;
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
		...sessionDefaults(feeding),
		locationLatitude: feeding?.locationLatitude?.toString() ?? '',
		locationLongitude: feeding?.locationLongitude?.toString() ?? '',
		type: feeding ? feeding.type : defaultType,
	};
}

export default function FeedingForm({
	defaultType = 'breast',
	draft,
	feeding,
	header,
	onClose,
	onSave,
	title,
}: FeedingFormProps) {
	const lastBottleContents = useLastBottleContents(draft?.id);
	const getLatestForProfile = useGetLatestFeedingSessionForProfile();
	const [saveFailed, setSaveFailed] = useState(false);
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
	>(feedingSessionFormToDataSchema, defaultValues, { retainDraft: !!draft });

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
		const updated: FeedingSession =
			parsedValues.type === 'bottle'
				? {
						...(feeding && feeding.type === 'bottle' ? feeding : undefined),
						...timing,
						amount: bottleAmount.fromInput(parsedValues.amount),
						contents: parsedValues.contents,
						id: feeding ? feeding.id : nanoid(),
						type: 'bottle',
					}
				: {
						...feeding,
						...timing,
						breast: parsedValues.breast,
						id: feeding?.id ?? nanoid(),
						type: 'breast',
					};
		if (onSave(updated) === false) {
			setSaveFailed(true);
			return;
		}
		onClose();
	};

	return (
		<EntityFormDialog
			contentClassName={draft && CARE_DIALOG_CONTENT}
			footer={
				<SessionFooter
					className={SAVE_BUTTON_CLASS_NAMES[kind]}

					disabled={
						formState.isSubmitting ||
						(isBottle && !isPickableBottleContents(contents))
					}
					onClose={onClose}
					saveLabel={draft && <CareDraftRecipient draft={draft} />}
				/>
			}
			form={form}
			onClose={onClose}
			onSave={handleSave}
			title={title}
		>
			<div className="grid gap-4 py-4">
				{header}
				{draft && (
					<CareDraftChildField
						disabled={formState.isSubmitting}
						draft={draft}
						onChange={
							draft.onChange &&
							((id) => {
								if (id === draft.id) return;
								if (!feeding) {
									const lastBottle = getLatestForProfile(id, 'type', 'bottle');
									setValue('type', getLatestForProfile(id)?.type ?? 'breast', {
										shouldValidate: true,
									});
									setValue('breast', 'left', { shouldValidate: true });
									setValue(
										'contents',
										lastBottle?.type === 'bottle'
											? lastBottle.contents
											: 'unspecified',
										{ shouldValidate: true },
									);
									setValue('amount', '', { shouldValidate: true });
								}
								setSaveFailed(false);
								draft.onChange?.(id);
							})
						}
					/>
				)}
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

				<SessionFields
					errors={formState.errors}
					placeholder={fbs(
						'e.g. good latch, sleepy, etc.',
						'Placeholder text for a textbox to note any notes during feeding',
					)}
					register={register}
				>
					{isBottle && (
						<BottleFields
							amount={register('amount')}
							contents={contents}
							onContentsChange={(value) =>
								setValue('contents', value, { shouldValidate: true })
							}
						/>
					)}
				</SessionFields>
				{saveFailed && <CareDraftSaveError />}
			</div>
		</EntityFormDialog>
	);
}
