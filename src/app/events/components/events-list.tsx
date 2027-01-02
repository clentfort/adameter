import type { Event } from '@/types/event';
import { format } from 'date-fns';
import { ArrowRight, Baby, Calendar, Milk } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryEntryCard from '@/components/history-entry-card';
import IndexedHistoryList from '@/components/indexed-history-list';
import Markdown from '@/components/markdown';
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useCareLayout } from '@/hooks/use-care-layout';
import { useEvent, useRemoveEvent } from '@/hooks/use-events';
import { useHistoryDialog } from '@/hooks/use-history-dialog';
import { useEventsByDate } from '@/hooks/use-tinybase-indexes';
import EventEntryDialog from './event-entry-dialog';

function buildEventHistoryUrl(
	basePath: '/feeding' | '/diaper',
	event: Event,
): string {
	const params = new URLSearchParams();
	params.set('from', event.startDate);
	params.set('to', event.endDate || event.startDate);
	params.set('event', event.title);
	if (event.color) {
		params.set('color', event.color);
	}
	return `${basePath}?${params}`;
}

function EventListItem({
	eventId,
	onDelete,
	onEdit,
}: {
	eventId: string;
	onDelete: (id: string) => void;
	onEdit: (event: Event) => void;
}) {
	const event = useEvent(eventId);
	const router = useRouter();

	if (!event) {
		return null;
	}

	const startDate = new Date(event.startDate);
	const endDate = event.endDate ? new Date(event.endDate) : null;
	const isOngoing = event.type === 'period' && !event.endDate;

	const extraActions = (
		<>
			<DropdownMenuItem
				onClick={() => router.push(buildEventHistoryUrl('/feeding', event))}
			>
				<Milk className="mr-2 h-4 w-4" />
				<fbt desc="Menu item to show feeding sessions during an event">
					Show Feeding Sessions
				</fbt>
			</DropdownMenuItem>
			<DropdownMenuItem
				onClick={() => router.push(buildEventHistoryUrl('/diaper', event))}
			>
				<Baby className="mr-2 h-4 w-4" />
				<fbt desc="Menu item to show diaper changes during an event">
					Show Diaper Changes
				</fbt>
			</DropdownMenuItem>
			<DropdownMenuSeparator />
		</>
	);

	return (
		<HistoryEntryCard
			accentColor={event.color || '#6366f1'}
			data-testid="event-entry"
			extraActions={extraActions}
			formattedTime={
				event.type === 'period' ? (
					<div className="flex items-center gap-1">
						<Calendar className="h-3 w-3" />
						<span>
							{format(startDate, 'dd.MM.yyyy')}
							{endDate && (
								<>
									<ArrowRight className="h-2 w-2 inline mx-1" />
									{format(endDate, 'dd.MM.yyyy')}
								</>
							)}
							{isOngoing && (
								<span className="ml-1 text-[10px]">
									<fbt desc="Label on an event that is still ongoing">
										ongoing
									</fbt>
								</span>
							)}
						</span>
					</div>
				) : null
			}
			header={event.title}
			location={{
				latitude: event.locationLatitude,
				longitude: event.locationLongitude,
			}}
			onDelete={() => onDelete(event.id)}
			onEdit={() => onEdit(event)}
		>
			{event.notes && (
				<Markdown className="text-sm text-muted-foreground">
					{event.notes}
				</Markdown>
			)}
			{event.excludeFromRecords && (
				<p className="text-xs text-muted-foreground">
					<fbt desc="Note on an event whose dates do not count towards statistics records">
						Excluded from records
					</fbt>
				</p>
			)}
		</HistoryEntryCard>
	);
}

export default function EventsList() {
	const [preview] = useCareLayout();
	const { close, confirmDelete, dialog, edit } = useHistoryDialog<Event>();
	const removeEvent = useRemoveEvent();
	const { dateKeys, indexId } = useEventsByDate();
	const draft = dialog.type === 'edit' ? dialog.entry : undefined;
	const latestEvent = useEvent(preview ? undefined : draft?.id);
	const eventToEdit = preview ? draft : latestEvent;

	const searchParams = useSearchParams();
	const from = searchParams.get('from');
	const to = searchParams.get('to');

	return (
		<>
			<IndexedHistoryList
				dateKeys={dateKeys}
				indexId={indexId}
				initialVisibleCount={from || to ? dateKeys.length : undefined}
			>
				{(eventId) => (
					<EventListItem
						eventId={eventId}
						key={eventId}
						onDelete={confirmDelete}
						onEdit={edit}
					/>
				)}
			</IndexedHistoryList>
			{dialog.type === 'delete' && (
				<DeleteEntryDialog
					entry={dialog.entry}
					onClose={close}
					onDelete={removeEvent}
				/>
			)}
			{eventToEdit && (
				<EventEntryDialog
					event={eventToEdit}
					onClose={close}
					title={
						<fbt desc="Title of the dialog to edit an event">
							Edit Event Entry
						</fbt>
					}
				/>
			)}
		</>
	);
}
