'use client';

import { useState } from 'react';
import HistoryHeader from '@/components/history-header';
import EventEntryDialog from './components/event-entry-dialog';
import EventsList from './components/events-list';

export default function EventsPage() {
	const [isAddEntryDialogOpen, setIsAddEntryDialogOpen] = useState(false);
	return (
		<>
			<div className="w-full">
				<HistoryHeader
					onAddEntry={() => setIsAddEntryDialogOpen(true)}
					title={<fbt desc="Title of the events page">Events</fbt>}
				/>
				<EventsList />
			</div>

			{isAddEntryDialogOpen && (
				<EventEntryDialog
					onClose={() => setIsAddEntryDialogOpen(false)}
					title={
						<fbt desc="Title of the dialog to add an event">
							Add Event Entry
						</fbt>
					}
				/>
			)}
		</>
	);
}
