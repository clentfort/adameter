import type { ComponentProps } from 'react';
import type CareGrowthForm from './care-growth-form';
import type CareTeethingForm from './care-teething-form';
import { lazy } from 'react';
import { useUpsertGrowthMeasurementForProfile } from '@/hooks/use-growth-measurements';
import { useUpsertToothForProfile } from '@/hooks/use-teething';
import MeasurementForm from './growth-form';
import TeethingForm from './teething-form';

// A returning offline user might only have the Classic form chunks cached.
// Keep the owner captured when opening the draft, even with Classic fields.
function OfflineGrowthForm({
	initialProfileId,
	measurement,
	onClose,
	title,
}: ComponentProps<typeof CareGrowthForm>) {
	const upsert = useUpsertGrowthMeasurementForProfile();
	return (
		<MeasurementForm
			{...(measurement && { measurement })}
			onClose={onClose}
			onSave={(next) => {
				const owner = measurement ? measurement.profileId : initialProfileId;
				return !!owner && upsert(next, owner, measurement?.profileId);
			}}
			title={title}
		/>
	);
}

function OfflineTeethingForm({
	initialProfileId,
	onClose,
	tooth,
}: ComponentProps<typeof CareTeethingForm>) {
	const upsert = useUpsertToothForProfile();
	return (
		<TeethingForm
			onClose={onClose}
			onSave={(next) => {
				if (!tooth.date && !next.date) return; // Clearing a new draft is a no-op.
				const owner = tooth.date ? tooth.profileId : initialProfileId;
				return (
					!!owner &&
					upsert(next, owner, tooth.date ? owner : undefined) === true
				);
			}}
			tooth={tooth}
		/>
	);
}

export const LazyCareGrowthForm = lazy(() =>
	import('./care-growth-form').catch(() => ({ default: OfflineGrowthForm })),
);

export const LazyCareTeethingForm = lazy(() =>
	import('./care-teething-form').catch(() => ({
		default: OfflineTeethingForm,
	})),
);
