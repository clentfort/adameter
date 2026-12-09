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
import PumpAmountField from './pump-amount-field';

export const PUMP_SAVE_BUTTON_CLASS_NAMES = {
	left: 'bg-left-breast hover:bg-left-breast-dark',
	right: 'bg-right-breast hover:bg-right-breast-dark',
} as const;

const pumpFinishSchema = pumpingFormSchema.pick({ amount: true });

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
		amount: amount.toInput(session.amount),
	});
	const { formState, register } = form;

	const save = (values: PumpFinishValues) => {
		upsertPumpingSession({
			...session,
			amount: amount.fromInput(values.amount),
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
						className={PUMP_SAVE_BUTTON_CLASS_NAMES[session.side]}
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
				<PumpAmountField amount={register('amount')} />
			</div>
		</EntityFormDialog>
	);
}
