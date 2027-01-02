'use client';

import type { ReactNode } from 'react';
import { lazy, Suspense, useState } from 'react';
import HistoryHeader from '@/components/history-header';
import { useCareLayout } from '@/hooks/use-care-layout';
import { useUpsertEvent } from '@/hooks/use-events';
import EventForm from './components/event-form';
import EventsList from './components/events-list';

const PreviewAddEventForm = lazy(() =>
	import('./components/preview-add-event-form').catch(() => ({
		default: ClassicAddEventForm,
	})),
);

export default function EventsPage() {
	const [preview] = useCareLayout();
	const [isAddEntryDialogOpen, setIsAddEntryDialogOpen] = useState(false);
	const close = () => setIsAddEntryDialogOpen(false);
	const dialogTitle = (
		<fbt desc="Title of the dialog to add an event">Add Event Entry</fbt>
	);
	return (
		<>
			<div className="w-full">
				<HistoryHeader
					onAddEntry={() => setIsAddEntryDialogOpen(true)}
					title={<fbt desc="Title of the events page">Events</fbt>}
				/>

				<EventsList />
			</div>

			{isAddEntryDialogOpen &&
				(preview ? (
					<Suspense fallback={null}>
						<PreviewAddEventForm onClose={close} title={dialogTitle} />
					</Suspense>
				) : (
					<ClassicAddEventForm onClose={close} title={dialogTitle} />
				))}
		</>
	);
}

function ClassicAddEventForm({
	onClose,
	title,
}: {
	onClose: () => void;
	title: ReactNode;
}) {
	const upsertEvent = useUpsertEvent();
	return <EventForm onClose={onClose} onSave={upsertEvent} title={title} />;
}
