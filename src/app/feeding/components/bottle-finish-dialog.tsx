import type { BottleFeedingSession } from '@/types/feeding';
import { z } from 'zod';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	useFeedingSession,
	useUpsertFeedingSession,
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
	sessionId: string;
}

/**
 * Shown after a bottle was stopped. The bottle is already saved; this adds
 * what was in it and how much was drunk.
 */
export default function BottleFinishDialog({
	onClose,
	sessionId,
}: BottleFinishDialogProps) {
	const session = useFeedingSession(sessionId);
	if (!session || session.type !== 'bottle') return null;

	return <BottleFinishForm onClose={onClose} session={session} />;
}

function BottleFinishForm({
	onClose,
	session,
}: {
	onClose: () => void;
	session: BottleFeedingSession;
}) {
	const upsertFeedingSession = useUpsertFeedingSession();
	const bottleAmount = useBottleAmount();
	const form = useEntityForm<BottleFinishValues>(bottleFinishSchema, {
		amount: bottleAmount.toInput(session.amount),
		contents: isPickableBottleContents(session.contents)
			? session.contents
			: undefined,
	});
	const { formState, register, setValue, watch } = form;
	const contents = watch('contents');

	const save = (values: BottleFinishValues) => {
		upsertFeedingSession({
			...session,
			amount: bottleAmount.fromInput(values.amount),
			contents: values.contents,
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
						className="bg-bottle hover:bg-bottle-dark"
						data-testid="save-button"
						disabled={formState.isSubmitting || !contents}
						type="submit"
					>
						<fbt common>Save</fbt>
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
			</div>
		</EntityFormDialog>
	);
}
