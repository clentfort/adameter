import type { BottleContents, FeedingSession } from '@/types/feeding';
import { isSameDay } from 'date-fns';
import { useState } from 'react';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryEntryCard from '@/components/history-entry-card';
import HistoryFilterIndicator from '@/components/history-filter-indicator';
import IndexedHistoryList from '@/components/indexed-history-list';
import { BOTTLE_COLOR, BREAST_COLORS } from '@/constants/colors';
import {
	useFeedingSession,
	useRemoveFeedingSession,
	useUpsertFeedingSession,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRange } from '@/hooks/use-history-range';
import { useTimeFormat } from '@/hooks/use-time-format';
import { useFeedingSessionsByDate } from '@/hooks/use-tinybase-indexes';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { formatEntryTime } from '@/utils/format-history-date';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import FeedingForm from './feeding-form';

function FeedingHistoryEntry({
	onDelete,
	onEdit,
	sessionId,
}: {
	onDelete: (sessionId: string) => void;
	onEdit: (sessionId: string) => void;
	sessionId: string;
}) {
	const session = useFeedingSession(sessionId);
	const [timeFormat] = useTimeFormat();
	const bottleAmount = useBottleAmount();

	if (!session) {
		return null;
	}

	const accentColor =
		session.type === 'bottle' ? BOTTLE_COLOR : BREAST_COLORS[session.breast];
	const durationInSeconds = getFeedingDurationInSeconds(session);
	const startDate = new Date(session.startTime);
	const endDate = new Date(session.endTime);
	const crossesMidnight = !isSameDay(startDate, endDate);

	return (
		<HistoryEntryCard
			accentColor={accentColor}
			data-testid="feeding-history-entry"
			formattedTime={
				<span>
					{formatEntryTime(
						session.startTime,
						timeFormat === '24h' ? 'HH:mm' : 'p',
					)}
				</span>
			}
			header={<FeedingHistoryEntryHeader session={session} />}
			location={{
				latitude: session.locationLatitude,
				longitude: session.locationLongitude,
			}}
			onDelete={() => onDelete(session.id)}
			onEdit={() => onEdit(session.id)}
		>
			<div className="text-sm space-y-1">
				{session.type === 'bottle' &&
					(session.contents !== 'unspecified' || session.amount) && (
						<p>
							{session.contents !== 'unspecified' && (
								<BottleContentsLabel contents={session.contents} />
							)}
							{session.contents !== 'unspecified' && session.amount && ' · '}
							{session.amount && (
								<span className="font-medium">
									{bottleAmount.format(session.amount)}
								</span>
							)}
						</p>
					)}
				{durationInSeconds > 0 && (
					<div className="flex items-center gap-1">
						<span>⏳</span>
						<span className="font-medium">
							{formatDurationAbbreviated(durationInSeconds)}
						</span>
					</div>
				)}
				{session.notes && (
					<p className="text-muted-foreground whitespace-pre-wrap">
						{session.notes}
					</p>
				)}
				{crossesMidnight && (
					<p className="text-xs text-muted-foreground italic">
						<fbt desc="A note describing that the feeding session crosses midnight">
							This session crosses midnight
						</fbt>
					</p>
				)}
			</div>
		</HistoryEntryCard>
	);
}

function FeedingHistoryEntryHeader({ session }: { session: FeedingSession }) {
	if (session.type === 'bottle') {
		return (
			<span>
				<fbt desc="Label indicating a feeding was done with a bottle">
					Bottle
				</fbt>
			</span>
		);
	}

	return (
		<span>
			{session.breast === 'left' ? (
				<fbt desc="Label indicating a feeding was done with the left breast">
					Left Breast
				</fbt>
			) : (
				<fbt desc="Label indicating a feeding was done with the right breast">
					Right Breast
				</fbt>
			)}
		</span>
	);
}

function BottleContentsLabel({
	contents,
}: {
	contents: Exclude<BottleContents, 'unspecified'>;
}) {
	switch (contents) {
		case 'breastMilk': {
			return (
				<fbt desc="What a bottle contained: pumped breast milk">
					Breast milk
				</fbt>
			);
		}
		case 'formula': {
			return <fbt desc="What a bottle contained: formula">Formula</fbt>;
		}
		case 'mixed': {
			return (
				<fbt desc="What a bottle contained: breast milk mixed with formula">
					Breast milk and formula
				</fbt>
			);
		}
	}
}

export default function FeedingHistoryList() {
	const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
	const [sessionToEditId, setSessionToEditId] = useState<string | null>(null);
	const removeFeedingSession = useRemoveFeedingSession();
	const upsertFeedingSession = useUpsertFeedingSession();
	const sessionToEdit = useFeedingSession(sessionToEditId ?? undefined);
	const { dateKeys, indexId } = useFeedingSessionsByDate();

	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({
			baseUrl: '/feeding',
			dateKeys,
		});

	return (
		<>
			<HistoryFilterIndicator {...historyFilterIndicatorProps} />

			<IndexedHistoryList {...indexedHistoryListProps} indexId={indexId}>
				{(sessionId) => (
					<FeedingHistoryEntry
						key={sessionId}
						onDelete={setSessionToDelete}
						onEdit={setSessionToEditId}
						sessionId={sessionId}
					/>
				)}
			</IndexedHistoryList>
			{sessionToDelete && (
				<DeleteEntryDialog
					entry={sessionToDelete}
					onClose={() => setSessionToDelete(null)}
					onDelete={removeFeedingSession}
				/>
			)}
			{sessionToEdit && (
				<FeedingForm
					feeding={sessionToEdit}
					onClose={() => setSessionToEditId(null)}
					onSave={upsertFeedingSession}
					title={
						<fbt desc="Title of a dialog that allows the user to edit a feeding session">
							Edit Feeding Session
						</fbt>
					}
				/>
			)}
		</>
	);
}
