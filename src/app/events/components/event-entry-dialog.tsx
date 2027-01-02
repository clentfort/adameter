import type { ReactNode } from 'react';
import type { Event } from '@/types/event';
import { lazy, Suspense } from 'react';
import { useCareLayout } from '@/hooks/use-care-layout';
import { useUpsertEvent } from '@/hooks/use-events';
import EventForm from './event-form';

type Props = {
	event?: Event;
	onClose: () => void;
	title: ReactNode;
};

const PreviewEventForm = lazy(() =>
	import('./preview-event-form').catch(() => ({ default: ClassicEventForm })),
);

function ClassicEventForm(props: Props) {
	const upsert = useUpsertEvent();
	return <EventForm {...props} onSave={upsert} />;
}

export default function EventEntryDialog(props: Props) {
	const [preview] = useCareLayout();
	if (!preview) return <ClassicEventForm {...props} />;
	return (
		<Suspense fallback={null}>
			<PreviewEventForm {...props} />
		</Suspense>
	);
}
