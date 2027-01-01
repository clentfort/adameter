import type { ReactNode } from 'react';
import type { FeedingSession } from '@/types/feeding';
import { fbs } from 'fbtee';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useFeedingForm } from '../hooks/use-feeding-form';
import BottleFields, { isPickableBottleContents } from './bottle-fields';
import { SessionFields, SessionFooter } from './session-fields';

interface FeedingFormProps {
	defaultType?: FeedingSession['type']; // For new entries.
	feeding?: FeedingSession;
	header?: ReactNode; // Shown above the fields.
	onClose: () => void;
	onSave: (session: FeedingSession) => void;
	title: ReactNode;
}

const SAVE_BUTTON_CLASS_NAMES = {
	bottle: 'bg-bottle hover:bg-bottle-dark',
	left: 'bg-left-breast hover:bg-left-breast-dark',
	right: 'bg-right-breast hover:bg-right-breast-dark',
} as const;

export default function FeedingForm({
	defaultType,
	feeding,
	header,
	onClose,
	onSave,
	title,
}: FeedingFormProps) {
	const { form, handleSave } = useFeedingForm({
		defaultType,
		feeding,
		onClose,
		onSave,
	});
	const { formState, register, setValue, watch } = form;

	const breast = watch('breast');
	const contents = watch('contents');
	const isBottle = watch('type') === 'bottle';
	const kind = isBottle ? 'bottle' : breast;

	return (
		<EntityFormDialog
			footer={
				<SessionFooter
					className={SAVE_BUTTON_CLASS_NAMES[kind]}

					disabled={
						formState.isSubmitting ||
						(isBottle && !isPickableBottleContents(contents))
					}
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
			</div>
		</EntityFormDialog>
	);
}
