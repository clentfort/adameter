import type { PumpingSession } from '@/types/pumping';
import { z } from 'zod';
import { EntityFormDialog } from '@/components/form/entity-form-dialog';
import { Button } from '@/components/ui/button';
import { useEntityForm } from '@/hooks/use-entity-form';
import {
	usePumpingSession,
	useUpsertPumpingSession,
} from '@/hooks/use-pumping-sessions';
import { pumpingFormSchema } from '@/types/pumping';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import PumpAmountFields from './pump-amount-fields';

const pumpFinishSchema = pumpingFormSchema.pick({
	amountLeft: true,
	amountRight: true,
});

type PumpFinishValues = z.infer<typeof pumpFinishSchema>;

interface PumpFinishDialogProps {
	onClose: () => void;
	sessionId: string;
}

/**
 * Shown after pumping was stopped. The session is already saved; this adds
 * how much was pumped.
 */
export default function PumpFinishDialog({
	onClose,
	sessionId,
}: PumpFinishDialogProps) {
	const session = usePumpingSession(sessionId);
	if (!session) return null;

	return <PumpFinishForm onClose={onClose} session={session} />;
}

function PumpFinishForm({
	onClose,
	session,
}: {
	onClose: () => void;
	session: PumpingSession;
}) {
	const upsertPumpingSession = useUpsertPumpingSession();
	const amount = useBottleAmount();
	const form = useEntityForm<PumpFinishValues>(pumpFinishSchema, {
		amountLeft: amount.toInput(session.amountLeft),
		amountRight: amount.toInput(session.amountRight),
	});
	const { formState, register } = form;

	const save = (values: PumpFinishValues) => {
		upsertPumpingSession({
			...session,
			amountLeft: amount.fromInput(values.amountLeft),
			amountRight: amount.fromInput(values.amountRight),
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
						className="bg-pump hover:bg-pump-dark"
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
			onSave={save}
			title={
				<fbt desc="Title of the dialog shown after pumping breast milk was stopped">
					Pumping done
				</fbt>
			}
		>
			<div className="grid gap-4 py-4">
				<PumpAmountFields
					amountLeft={register('amountLeft')}
					amountRight={register('amountRight')}
					side={session.side}
				/>
			</div>
		</EntityFormDialog>
	);
}
