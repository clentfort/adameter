import type {
	PumpingFormData,
	PumpingFormValues,
	PumpingSession,
	PumpingSide,
} from '@/types/pumping';
import { nanoid } from 'nanoid';
import { useMemo } from 'react';
import { useEntityForm } from '@/hooks/use-entity-form';
import { pumpingFormToDataSchema } from '@/types/pumping';
import { sessionDefaults } from '../components/session-fields';
import { useBottleAmount } from './use-bottle-amount';

/** Values and saving of the pumping entry form, without its layout. */
export function usePumpingForm({
	defaultSide = 'left',
	onClose,
	onSave,
	retainDraft,
	session,
}: {
	defaultSide?: PumpingSide; // For new entries.
	onClose: () => void;
	onSave: (session: PumpingSession) => void;
	/** Keep what was entered when the defaults change. */
	retainDraft?: boolean;
	session?: PumpingSession;
}) {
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
		{ retainDraft },
	);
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

	return { form, handleSave };
}
