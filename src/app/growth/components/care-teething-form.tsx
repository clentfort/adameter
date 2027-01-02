import type { ToothDraft } from '@/types/teething';
import { useState } from 'react';
import { CareDialog } from '@/components/care/care-dialog';
import { Button } from '@/components/ui/button';
import { useUpsertToothForProfile } from '@/hooks/use-teething';
import { clearToothEruption } from '../utils/teething';
import { ToothFormFields, ToothFormTitle, useToothForm } from './teething-form';

export default function CareTeethingForm({
	initialProfileId,
	onClose,
	tooth,
}: {
	initialProfileId?: string;
	onClose: () => void;
	tooth: ToothDraft;
}) {
	const originalId = tooth.date ? tooth.profileId : undefined;
	const [id, setId] = useState(originalId ?? initialProfileId ?? '');
	const [error, setError] = useState<'already-recorded' | 'stale'>();
	const form = useToothForm(tooth, true);
	const upsert = useUpsertToothForProfile();

	const save = (nextTooth: ToothDraft) => {
		const result =
			!tooth.date || originalId ? upsert(nextTooth, id, originalId) : false;
		if (result === true) onClose();
		else setError(result === false ? 'stale' : result);
	};

	return (
		<CareDialog
			draft={{ id, onChange: setId, originalId }}
			error={
				error === 'already-recorded' && (
					<fbt desc="Shown when adding or moving a tooth eruption to a child who already has a record for that tooth">
						This child already has a record for this tooth.
					</fbt>
				)
			}
			form={form}
			onChildChange={(nextId) => {
				setId(nextId);
				setError(undefined);
			}}
			onClose={onClose}
			onSave={(values) =>
				save({ ...tooth, date: values.date, notes: values.notes })
			}
			saveFailed={error === 'stale'}
			title={<ToothFormTitle toothId={tooth.toothId} />}
		>
			<ToothFormFields form={form} showErrors />
			{originalId && id === originalId && (
				<Button
					className="justify-self-start"
					disabled={form.formState.isSubmitting}
					onClick={() => save(clearToothEruption(tooth))}
					type="button"
					variant="outline"
				>
					<fbt desc="Clear teething data">Clear</fbt>
				</Button>
			)}
		</CareDialog>
	);
}
