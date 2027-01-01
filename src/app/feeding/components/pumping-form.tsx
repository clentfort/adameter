import type { ReactNode } from 'react';
import type {
	PumpingFormData,
	PumpingFormValues,
	PumpingSession,
	PumpingSide,
} from '@/types/pumping';
import { nanoid } from 'nanoid';
import { useId, useMemo } from 'react';
import { CARE_DIALOG_CONTENT } from '@/app/diaper/components/care-draft-child';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useEntityForm } from '@/hooks/use-entity-form';
import { pumpingFormToDataSchema, pumpingSideSchema } from '@/types/pumping';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import PumpAmountField from './pump-amount-field';
import { PUMP_SAVE_BUTTON_CLASS_NAMES } from './pump-finish-dialog';
import PumpingSideLabel from './pumping-side-label';
import {
	sessionDefaults,
	SessionFields,
	SessionFooter,
} from './session-fields';

interface PumpingFormProps {
	defaultSide?: PumpingSide; // For new entries.
	header?: ReactNode; // Shown above the fields.
	onClose: () => void;
	onSave: (session: PumpingSession) => void;
	preview?: boolean;
	session?: PumpingSession;
	title: ReactNode;
}

export default function PumpingForm({
	defaultSide = 'left',
	header,
	onClose,
	onSave,
	preview = false,
	session,
	title,
}: PumpingFormProps) {
	const id = useId();
	const amount = useBottleAmount();
	const defaultValues = useMemo<PumpingFormValues>(
		() => ({
			amount: amount.toInput(session?.amount),
			...sessionDefaults(session),
			side: session?.side ?? defaultSide,
		}),
		[amount, defaultSide, session],
	);

	const form = useEntityForm<PumpingFormValues, undefined, PumpingFormData>(
		pumpingFormToDataSchema,
		defaultValues,
		{ retainDraft: preview },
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
			contentClassName={preview ? CARE_DIALOG_CONTENT : undefined}
			footer={
				<SessionFooter
					className={
						preview
							? `min-h-11 ${PUMP_SAVE_BUTTON_CLASS_NAMES[side]}`
							: PUMP_SAVE_BUTTON_CLASS_NAMES[side]
					}

					disabled={formState.isSubmitting}
					onClose={onClose}
				/>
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

				<SessionFields errors={formState.errors} id={id} register={register}>
					<PumpAmountField amount={register('amount')} />
				</SessionFields>
			</div>
		</EntityFormDialog>
	);
}
