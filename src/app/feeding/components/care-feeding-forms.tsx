import type { ReactNode } from 'react';
import type { CareDraftChild } from '@/components/care/care-dialog';
import type { BottleFeedingSession, FeedingSession } from '@/types/feeding';
import type { PumpingSession, PumpingSide } from '@/types/pumping';
import { fbs } from 'fbtee';
import { useState } from 'react';
import { z } from 'zod';
import { CareDialog } from '@/components/care/care-dialog';
import { ChoiceGroup } from '@/components/care/choice';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	useFeedingSession,
	useGetLatestFeedingSessionForProfile,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import { useFeedingForm } from '../hooks/use-feeding-form';
import { usePumpingForm } from '../hooks/use-pumping-form';
import BottleFields, { isPickableBottleContents } from './bottle-fields';
import PumpAmountField from './pump-amount-field';
import { SessionFields } from './session-fields';

// Functions, so that the text follows a change of language.
const leftLabel = () => (
	<fbt desc="Label for a radio button that indicates the left breast was used to feed">
		Left Breast
	</fbt>
);
const rightLabel = () => (
	<fbt desc="Label for a radio button that indicates the right breast was used to feed">
		Right Breast
	</fbt>
);

export function CareFeedingForm({
	defaultType,
	draft,
	feeding,
	header,
	onClose,
	onSave,
}: {
	defaultType?: FeedingSession['type'];
	draft: CareDraftChild;
	feeding?: FeedingSession;
	header?: ReactNode;
	onClose: () => void;
	onSave: (session: FeedingSession) => void | boolean;
}) {
	const getLatestForProfile = useGetLatestFeedingSessionForProfile();
	const { form, handleSave, saveFailed, setSaveFailed } = useFeedingForm({
		defaultType,
		feeding,
		onClose,
		onSave,
		profileId: draft.id,
		retainDraft: true,
	});
	const { formState, register, setValue, watch } = form;
	const contents = watch('contents');
	const isBottle = watch('type') === 'bottle';
	const kind = isBottle ? 'bottle' : watch('breast');

	const changeChild = (id: string) => {
		if (id === draft.id) return;
		if (!feeding) {
			// How this child was fed last, not how the other one was.
			const lastBottle = getLatestForProfile(id, 'type', 'bottle');
			const options = { shouldValidate: true };
			setValue('type', getLatestForProfile(id)?.type ?? 'breast', options);
			setValue('breast', 'left', options);
			setValue(
				'contents',
				lastBottle?.type === 'bottle' ? lastBottle.contents : 'unspecified',
				options,
			);
			setValue('amount', '', options);
		}
		setSaveFailed(false);
		draft.onChange?.(id);
	};

	return (
		<CareDialog
			draft={draft}
			form={form}
			onChildChange={changeChild}
			onClose={onClose}
			onSave={handleSave}
			saveDisabled={isBottle && !isPickableBottleContents(contents)}
			saveFailed={saveFailed}
			title={
				feeding ? (
					<fbt desc="Title of the dialog to edit a feeding, followed by the child's name">
						Edit feeding for
					</fbt>
				) : (
					<fbt desc="Title of the dialog to add a feeding, followed by the child's name">
						Feeding for
					</fbt>
				)
			}
		>
			{header}
			{(!feeding || feeding.type === 'breast') && (
				<ChoiceGroup<'bottle' | 'left' | 'right'>
					legend={
						feeding ? (
							<fbt desc="Label for a radio group that allows the user to select which breat was used to feed">
								Breast
							</fbt>
						) : (
							<fbt desc="Label for a radio group to choose how a baby was fed: with the left breast, the right breast or a bottle">
								Fed with
							</fbt>
						)
					}
					onChange={(value) => {
						setValue('type', value === 'bottle' ? 'bottle' : 'breast', {
							shouldValidate: true,
						});
						if (value !== 'bottle')
							setValue('breast', value, { shouldValidate: true });
					}}
					options={[
						{
							label: leftLabel(),
							testId: 'left-breast-radio',
							tone: 'left',
							value: 'left',
						},
						{
							label: rightLabel(),
							testId: 'right-breast-radio',
							tone: 'right',
							value: 'right',
						},
						...(feeding
							? []
							: [
									{
										label: (
											<fbt desc="Label for a radio button that indicates a bottle was used to feed">
												Bottle
											</fbt>
										),
										testId: 'bottle-radio',
										tone: 'bottle',
										value: 'bottle',
									} as const,
								]),
					]}
					value={kind}
				/>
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
		</CareDialog>
	);
}

/** Pumping belongs to the household, so it has no child. */
export function CarePumpingForm({
	defaultSide,
	header,
	onClose,
	onSave,
	session,
}: {
	defaultSide?: PumpingSide;
	header?: ReactNode;
	onClose: () => void;
	onSave: (session: PumpingSession) => void;
	session?: PumpingSession;
}) {
	const { form, handleSave } = usePumpingForm({
		defaultSide,
		onClose,
		onSave,
		retainDraft: true,
		session,
	});
	const { formState, register, setValue, watch } = form;

	return (
		<CareDialog
			form={form}
			onClose={onClose}
			onSave={handleSave}
			title={
				session ? (
					<fbt desc="Title of a dialog that allows the user to edit a pumping session">
						Edit Pumping Session
					</fbt>
				) : (
					<fbt desc="Title of the dialog to add a past pumping session">
						Add Pumping Entry
					</fbt>
				)
			}
		>
			{header}
			<ChoiceGroup<PumpingSide>
				legend={
					<fbt desc="Label for a radio group to choose which breast was pumped">
						Side
					</fbt>
				}
				onChange={(side) => setValue('side', side, { shouldValidate: true })}
				options={[
					{
						label: leftLabel(),
						testId: 'pump-left-radio',
						tone: 'left',
						value: 'left',
					},
					{
						label: rightLabel(),
						testId: 'pump-right-radio',
						tone: 'right',
						value: 'right',
					},
				]}
				value={watch('side')}
			/>
			<SessionFields errors={formState.errors} register={register}>
				<PumpAmountField amount={register('amount')} />
			</SessionFields>
		</CareDialog>
	);
}

/** Adds a past feed or pumping session. */
export function CareAddEntry({
	defaultFeedingType,
	draft,
	nextBreast,
	onClose,
	onSaveFeeding,
	onSavePumping,
}: {
	defaultFeedingType: FeedingSession['type'];
	draft: CareDraftChild;
	nextBreast: 'left' | 'right';
	onClose: () => void;
	onSaveFeeding: (session: FeedingSession) => boolean;
	onSavePumping: (session: PumpingSession) => void;
}) {
	const [kind, setKind] = useState<'feeding' | 'pumping'>('feeding');
	const header = (
		<ChoiceGroup
			legend={
				<span className="sr-only">
					<fbt desc="Accessible label of the choice between adding a feeding or a pumping session">
						Kind of entry
					</fbt>
				</span>
			}
			onChange={setKind}
			options={[
				{
					label: (
						<fbt desc="Tab to add either a breast or bottle feeding in the preview">
							Feeding
						</fbt>
					),
					testId: 'add-feeding-tab',
					value: 'feeding',
				},
				{
					label: (
						<fbt desc="Tab in the dialog to add an entry, to add a pumping session">
							Pumping
						</fbt>
					),
					testId: 'add-pumping-tab',
					value: 'pumping',
				},
			]}
			value={kind}
		/>
	);

	return kind === 'pumping' ? (
		<CarePumpingForm
			defaultSide={nextBreast}
			header={header}
			onClose={onClose}
			onSave={onSavePumping}
		/>
	) : (
		<CareFeedingForm
			defaultType={defaultFeedingType}
			draft={draft}
			header={header}
			onClose={onClose}
			onSave={onSaveFeeding}
		/>
	);
}

const bottleFinishSchema = z.object({
	amount: z.string().refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	}),
	contents: z.enum(['breastMilk', 'formula']),
});

/** Completes a stopped bottle for the child its timer was started for. */
export function CareBottleFinish({
	onClose,
	owner,
	sessionId,
}: {
	onClose: () => void;
	owner: string;
	sessionId: string;
}) {
	const session = useFeedingSession(sessionId, true);
	if (session?.type !== 'bottle' || session.profileId !== owner) return null;
	return <BottleFinishForm onClose={onClose} owner={owner} session={session} />;
}

function BottleFinishForm({
	onClose,
	owner,
	session,
}: {
	onClose: () => void;
	owner: string;
	session: BottleFeedingSession;
}) {
	const upsert = useUpsertFeedingSessionForProfile();
	const [saveFailed, setSaveFailed] = useState(false);
	const bottleAmount = useBottleAmount();
	const form = useEntityForm<z.infer<typeof bottleFinishSchema>>(
		bottleFinishSchema,
		{
			amount: bottleAmount.toInput(session.amount),
			contents: isPickableBottleContents(session.contents)
				? session.contents
				: undefined,
		},
		{ retainDraft: true },
	);
	const contents = form.watch('contents');

	return (
		<CareDialog
			draft={{ feature: 'trackFeeding', id: owner }}
			form={form}
			onClose={onClose}
			onSave={(values) => {
				const saved = upsert(
					{
						...session,
						amount: bottleAmount.fromInput(values.amount),
						contents: values.contents,
					},
					owner,
					owner,
				);
				if (saved) onClose();
				else setSaveFailed(true);
			}}
			saveDisabled={!contents}
			saveFailed={saveFailed}
			title={
				<fbt desc="Title of the dialog shown after a bottle was stopped, followed by the child's name">
					Bottle for
				</fbt>
			}
		>
			<BottleFields
				amount={form.register('amount')}
				contents={contents}
				onContentsChange={(value) =>
					form.setValue('contents', value, { shouldValidate: true })
				}
			/>
		</CareDialog>
	);
}
