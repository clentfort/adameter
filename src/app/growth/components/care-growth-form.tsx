import type { ReactNode } from 'react';
import type { GrowthMeasurement } from '@/types/growth';
import { useState } from 'react';
import { CareDialog } from '@/components/care/care-dialog';
import { useUpsertGrowthMeasurementForProfile } from '@/hooks/use-growth-measurements';
import { GrowthFormFields, useGrowthForm } from './growth-form';

export default function CareGrowthForm({
	initialProfileId,
	measurement,
	onClose,
	title,
}: {
	initialProfileId?: string;
	measurement?: GrowthMeasurement;
	onClose: () => void;
	title: ReactNode;
}) {
	const originalId = measurement?.profileId;
	const [id, setId] = useState(originalId ?? initialProfileId ?? '');
	const [saveFailed, setSaveFailed] = useState(false);
	const upsert = useUpsertGrowthMeasurementForProfile();
	const { form, getMeasurement, isImperial } = useGrowthForm(measurement, true);

	return (
		<CareDialog
			draft={{ id, onChange: setId, originalId }}
			form={form}
			onChildChange={(nextId) => {
				setId(nextId);
				setSaveFailed(false);
			}}
			onClose={onClose}
			onSave={(values) => {
				if (
					(!measurement || originalId) &&
					upsert(getMeasurement(values), id, originalId)
				) {
					onClose();
				} else {
					setSaveFailed(true);
				}
			}}
			saveFailed={saveFailed}
			title={title}
		>
			<GrowthFormFields form={form} isImperial={isImperial} />
		</CareDialog>
	);
}
