'use client';

import { lazy, Suspense } from 'react';
import { useCareLayout } from '@/hooks/use-care-layout';
import LegacyDiapersSettings from './legacy-diapers-settings';

const PreviewDiapersSettings = lazy(() =>
	import('./preview-diapers-settings').catch(() => ({
		default: LegacyDiapersSettings,
	})),
);

export default function DiapersSettingsPage() {
	const [previewEnabled] = useCareLayout();
	if (!previewEnabled) return <LegacyDiapersSettings />;

	return (
		<Suspense fallback={<LegacyDiapersSettings />}>
			<PreviewDiapersSettings />
		</Suspense>
	);
}
