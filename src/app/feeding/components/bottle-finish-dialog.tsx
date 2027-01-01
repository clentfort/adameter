import type { BottleFeedingSession } from '@/types/feeding';
import { useState } from 'react';
import { z } from 'zod';
import {
	CARE_DIALOG_CONTENT,
	CareDraftRecipient,
	CareDraftSaveError,
} from '@/app/diaper/components/care-draft-child';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	useFeedingSession,
	useUpsertFeedingSession,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import BottleFields, { isPickableBottleContents } from './bottle-fields';

const bottleFinishSchema = z.object({
	amount: z.string().refine((value) => value === '' || Number(value) > 0, {
		message: 'Amount must be positive',
	}),
	contents: z.enum(['breastMilk', 'formula']),
});

type BottleFinishValues = z.infer<typeof bottleFinishSchema>;

interface BottleFinishDialogProps {
	onClose: () => void;
	owner?: string;
	sessionId: string;
}

/**
 * Shown after a bottle was stopped. The bottle is already saved; this adds
 * what was in it and how much was drunk.
 */
export default function BottleFinishDialog({
	onClose,
	owner,
	sessionId,
}: BottleFinishDialogProps) {
	const session = useFeedingSession(sessionId, !!owner);
	if (
		!session ||
		session.type !== 'bottle' ||
		(owner && session.profileId !== owner)
	)
		return null;

	return <BottleFinishForm onClose={onClose} owner={owner} session={session} />;
}

function BottleFinishForm({
	onClose,
	owner,
	session,
}: {
	onClose: () => void;
	owner?: string;
	session: BottleFeedingSession;
}) {
	const upsertFeedingSession = useUpsertFeedingSession();
	const upsertForProfile = useUpsertFeedingSessionForProfile();
	const [saveFailed, setSaveFailed] = useState(false);
	const bottleAmount = useBottleAmount();
	const form = useEntityForm<BottleFinishValues>(
		bottleFinishSchema,
		{
			amount: bottleAmount.toInput(session.amount),
			contents: isPickableBottleContents(session.contents)
				? session.contents
				: undefined,
		},
		{ retainDraft: !!owner },
	);
	const { formState, register, setValue, watch } = form;
	const contents = watch('contents');

	const save = (values: BottleFinishValues) => {
		const updated = {
			...session,
			amount: bottleAmount.fromInput(values.amount),
			contents: values.contents,
		};
		if (owner) {
			if (!upsertForProfile(updated, owner, owner)) {
				setSaveFailed(true);
				return;
			}
		} else upsertFeedingSession(updated);
		onClose();
	};

	return (
		<EntityFormDialog
			contentClassName={owner ? CARE_DIALOG_CONTENT : undefined}
			footer={
				<div className="flex justify-end gap-2 mt-6">
					<Button
						className={owner ? 'min-h-11' : undefined}
						onClick={onClose}
						type="button"
						variant="outline"
					>
						<fbt common>Cancel</fbt>
					</Button>
					<Button
						className={
							owner
								? 'min-h-11 bg-bottle hover:bg-bottle-dark'
								: 'bg-bottle hover:bg-bottle-dark'
						}
						data-testid="save-button"
						disabled={formState.isSubmitting || !contents}
						type="submit"
					>
						{owner ? (
							<CareDraftRecipient
								draft={{ feature: 'trackFeeding', id: owner }}
							/>
						) : (
							<fbt common>Save</fbt>
						)}
					</Button>
				</div>
			}
			form={form}
			onClose={onClose}
			onSave={save}
			title={
				<fbt desc="Title of the dialog shown after a bottle feeding was stopped">
					Bottle done
				</fbt>
			}
		>
			<div className="grid gap-4 py-4">
				<BottleFields
					amount={register('amount')}
					contents={contents}
					onContentsChange={(value) =>
						setValue('contents', value, { shouldValidate: true })
					}
				/>
				{saveFailed && <CareDraftSaveError />}
			</div>
		</EntityFormDialog>
	);
}
