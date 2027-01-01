import type { BottleContents, FeedingSession } from '@/types/feeding';
import { isSameDay } from 'date-fns';
import { useMemo } from 'react';
import { useStore } from 'tinybase/ui-react';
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
import { useHistoryDialog } from '@/hooks/use-history-dialog';
import { useHistoryRange } from '@/hooks/use-history-range';
import {
	usePumpingSession,
	useRemovePumpingSession,
	useUpsertPumpingSession,
} from '@/hooks/use-pumping-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import {
	useDateSliceRowIds,
	useFeedingSessionsByDate,
	usePumpingSessionRowIds,
	usePumpingSessionsByDate,
} from '@/hooks/use-tinybase-indexes';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { formatEntryTime } from '@/utils/format-history-date';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import FeedingForm from './feeding-form';
import PumpingForm from './pumping-form';
import PumpingHistoryEntry from './pumping-history-entry';

// Pumping sessions share the list with feeds; their row ids get this prefix.
export const PUMPING_ROW_PREFIX = 'pumping:';

function getStartTimestamp(
	store: ReturnType<typeof useStore>,
	tableId: string,
	rowId: string,
): number {
	const startTime = store?.getCell(tableId, rowId, 'startTime');
	const timestamp = typeof startTime === 'string' ? Date.parse(startTime) : 0;
	return Number.isNaN(timestamp) ? 0 : timestamp;
}

/**
 * The feeds of the selected child and the household's pumping sessions of one
 * day, newest first.
 */
export function useFeedingHistoryRowIds(
	indexId: string,
	dateKey: string,
): string[] {
	const store = useStore();
	const feedingIds = useDateSliceRowIds(indexId, dateKey);
	const pumpingIds = usePumpingSessionRowIds(dateKey);

	return useMemo(() => {
		if (pumpingIds.length === 0) return feedingIds;

		return [
			...feedingIds.map((id) => ({
				key: id,
				timestamp: getStartTimestamp(store, TABLE_IDS.FEEDING_SESSIONS, id),
			})),
			...pumpingIds.map((id) => ({
				key: `${PUMPING_ROW_PREFIX}${id}`,
				timestamp: getStartTimestamp(store, TABLE_IDS.PUMPING_SESSIONS, id),
			})),
		]
			.sort((a, b) => b.timestamp - a.timestamp)
			.map(({ key }) => key);
	}, [feedingIds, pumpingIds, store]);
}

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

type SessionTarget = { id: string; kind: 'pump' | 'feed' };

export default function FeedingHistoryList() {
	const { close, confirmDelete, dialog, edit } = useHistoryDialog<
		SessionTarget,
		SessionTarget
	>();
	const removeFeedingSession = useRemoveFeedingSession();
	const upsertFeedingSession = useUpsertFeedingSession();
	const sessionToEdit = useFeedingSession(
		dialog.type === 'edit' && dialog.entry.kind === 'feed'
			? dialog.entry.id
			: undefined,
	);
	const removePumpingSession = useRemovePumpingSession();
	const upsertPumpingSession = useUpsertPumpingSession();
	const pumpingToEdit = usePumpingSession(
		dialog.type === 'edit' && dialog.entry.kind === 'pump'
			? dialog.entry.id
			: undefined,
	);
	const { dateKeys: feedingDateKeys, indexId } = useFeedingSessionsByDate();
	const { dateKeys: pumpingDateKeys } = usePumpingSessionsByDate();
	const dateKeys = useMemo(
		() =>
			[...new Set([...feedingDateKeys, ...pumpingDateKeys])].sort((a, b) =>
				b.localeCompare(a),
			),
		[feedingDateKeys, pumpingDateKeys],
	);

	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({
			baseUrl: '/feeding',
			dateKeys,
		});

	return (
		<>
			<HistoryFilterIndicator {...historyFilterIndicatorProps} />

			<IndexedHistoryList
				{...indexedHistoryListProps}
				indexId={indexId}
				useRowIds={useFeedingHistoryRowIds}
			>
				{(rowId) =>
					rowId.startsWith(PUMPING_ROW_PREFIX) ? (
						<PumpingHistoryEntry
							onDelete={(id) => confirmDelete({ id, kind: 'pump' })}
							onEdit={(id) => edit({ id, kind: 'pump' })}
							sessionId={rowId.slice(PUMPING_ROW_PREFIX.length)}
						/>
					) : (
						<FeedingHistoryEntry
							onDelete={(id) => confirmDelete({ id, kind: 'feed' })}
							onEdit={(id) => edit({ id, kind: 'feed' })}
							sessionId={rowId}
						/>
					)
				}
			</IndexedHistoryList>
			{dialog.type === 'delete' && (
				<DeleteEntryDialog
					entry={dialog.entry.id}
					onClose={close}
					onDelete={
						dialog.entry.kind === 'pump'
							? removePumpingSession
							: removeFeedingSession
					}
				/>
			)}
			{pumpingToEdit && (
				<PumpingForm
					onClose={close}
					onSave={upsertPumpingSession}
					session={pumpingToEdit}
					title={
						<fbt desc="Title of a dialog that allows the user to edit a pumping session">
							Edit Pumping Session
						</fbt>
					}
				/>
			)}
			{sessionToEdit && (
				<FeedingForm
					feeding={sessionToEdit}
					onClose={close}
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
