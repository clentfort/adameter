import type { ReactNode } from 'react';
import type {
	PumpingFormData,
	PumpingFormValues,
	PumpingSession,
	PumpingSide,
} from '@/types/pumping';
import { nanoid } from 'nanoid';
import { useId, useMemo } from 'react';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useEntityForm } from '@/hooks/use-entity-form';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { pumpingFormToDataSchema, pumpingSideSchema } from '@/types/pumping';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import PumpAmountField from './pump-amount-field';
import { PUMP_SAVE_BUTTON_CLASS_NAMES } from './pump-finish-dialog';
import PumpingSideLabel from './pumping-side-label';

interface PumpingFormProps {
	defaultSide?: PumpingSide; // For new entries.
	header?: ReactNode; // Shown above the fields.
	onClose: () => void;
	onSave: (session: PumpingSession) => void;
	session?: PumpingSession;
	title: ReactNode;
}

export default function PumpingForm({
	defaultSide = 'left',
	header,
	onClose,
	onSave,
	session,
	title,
}: PumpingFormProps) {
	const id = useId();
	const amount = useBottleAmount();
	const defaultValues = useMemo<PumpingFormValues>(
		() => ({
			amount: amount.toInput(session?.amount),
			date: dateToDateInputValue(session?.startTime ?? new Date()),
			duration: session
				? Math.round(getFeedingDurationInSeconds(session) / 60).toString()
				: '',
			notes: session?.notes ?? '',
			side: session?.side ?? defaultSide,
			time: dateToTimeInputValue(session?.startTime ?? new Date()),
		}),
		[amount, defaultSide, session],
	);

	const form = useEntityForm<PumpingFormValues, undefined, PumpingFormData>(
		pumpingFormToDataSchema,
		defaultValues,
	);
	const { formState, register, setValue, watch } = form;
	const side = watch('side');

	const handleSave = (values: PumpingFormData) => {
		onSave({
			...session,
			amount: amount.fromInput(values.amount),
			endTime: values.endTime,
			id: session?.id ?? nanoid(),
			notes: values.notes,
			side: values.side,
			startTime: values.startTime,
		});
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
						className={PUMP_SAVE_BUTTON_CLASS_NAMES[side]}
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
				{header}
				<div className="space-y-2">
					<Label>
						<fbt desc="Label for a radio group to choose which breast was pumped">
							Side
						</fbt>
					</Label>
					<RadioGroup
						className="flex flex-wrap gap-4"
						onValueChange={(value) => {
							const parsed = pumpingSideSchema.safeParse(value);
							if (parsed.success) {
								setValue('side', parsed.data, { shouldValidate: true });
							}
						}}
						value={side}
					>
						{pumpingSideSchema.options.map((option: PumpingSide) => (
							<div className="flex items-center space-x-2" key={option}>
								<RadioGroupItem
									className={
										option === 'left'
											? 'text-left-breast border-left-breast'
											: 'text-right-breast border-right-breast'
									}
									data-testid={`pump-${option}-radio`}
									id={`${id}-${option}`}
									value={option}
								/>
								<Label htmlFor={`${id}-${option}`}>
									<PumpingSideLabel side={option} />
								</Label>
							</div>
						))}
					</RadioGroup>
				</div>

				<DateTimeInputs
					dateField="date"
					dateLabel={<fbt desc="Label for a date input">Date</fbt>}
					errors={formState.errors}
					register={register}
					timeField="time"
					timeLabel={
						<fbt desc="Label for a time input that sets when pumping started">
							Start Time
						</fbt>
					}
				/>

				<div className="space-y-2">
					<Label htmlFor={`${id}-duration`}>
						<fbt desc="Label for a number input that sets how long pumping took in minutes">
							Duration (minutes)
						</fbt>
					</Label>
					<Input
						id={`${id}-duration`}
						min="0"
						type="number"
						{...register('duration')}
					/>
				</div>

				<PumpAmountField amount={register('amount')} />

				<div className="space-y-2">
					<Label htmlFor={`${id}-notes`}>
						<fbt desc="Label for a textbox to note anything about a pumping session">
							Notes
						</fbt>
					</Label>
					<Textarea id={`${id}-notes`} {...register('notes')} />
				</div>
			</div>
		</EntityFormDialog>
	);
}
