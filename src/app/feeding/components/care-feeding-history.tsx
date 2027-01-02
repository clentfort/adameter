import type { ReactNode } from 'react';
import type { FeedingSession } from '@/types/feeding';
import type { PumpingSession } from '@/types/pumping';
import { isSameDay } from 'date-fns';
import { fbs } from 'fbtee';
import { Droplet, Milk } from 'lucide-react';
import { useState } from 'react';
import { useCell } from 'tinybase/ui-react';
import styles from '@/components/care/care.module.css';
import { HistoryRow } from '@/components/care/history-row';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryFilterIndicator from '@/components/history-filter-indicator';
import IndexedHistoryList from '@/components/indexed-history-list';
import {
	useFeedingSession,
	useRemoveFeedingSession,
	useUpsertFeedingSessionForProfile,
} from '@/hooks/use-feeding-sessions';
import { useHistoryRange } from '@/hooks/use-history-range';
import {
	usePumpingSession,
	useRemovePumpingSession,
	useUpsertPumpingSession,
} from '@/hooks/use-pumping-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import {
	useFeedingSessionsByDate,
	usePumpingSessionRowIds,
	usePumpingSessionsByDate,
} from '@/hooks/use-tinybase-indexes';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { getFeedingTimerRowId } from '@/types/active-session';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { formatEntryTime } from '@/utils/format-history-date';
import { careFeedingHref } from '../care-feeding-view';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import { CareFeedingForm, CarePumpingForm } from './care-feeding-forms';

function useHouseholdPumpingRowIds(_indexId: string, dateKey: string) {
	return usePumpingSessionRowIds(dateKey);
}

function sideLetter(side: 'left' | 'right') {
	return side === 'left'
		? fbs('L', 'One letter for the left breast on a history tile')
		: fbs('R', 'One letter for the right breast on a history tile');
}

function useSessionText() {
	const [timeFormat] = useTimeFormat();
	return (session: FeedingSession | PumpingSession) => {
		const duration = getFeedingDurationInSeconds(session);
		return {
			duration: duration > 0 ? formatDurationAbbreviated(duration) : undefined,
			overnight: !isSameDay(
				new Date(session.startTime),
				new Date(session.endTime),
			),
			time: formatEntryTime(
				session.startTime,
				timeFormat === '24h' ? 'HH:mm' : 'p',
			),
		};
	};
}

function notesOf(session: FeedingSession | PumpingSession, overnight: boolean) {
	if (!session.notes && !overnight) return undefined;
	return (
		<>
			{session.notes && <p className="whitespace-pre-wrap">{session.notes}</p>}
			{overnight && (
				<p>
					<fbt desc="A note describing that the feeding session crosses midnight">
						This session crosses midnight
					</fbt>
				</p>
			)}
		</>
	);
}

function FeedingEntry({
	onDelete,
	onEdit,
	sessionId,
}: {
	onDelete: () => void;
	onEdit: (session: FeedingSession) => void;
	sessionId: string;
}) {
	const session = useFeedingSession(sessionId);
	const describe = useSessionText();
	const bottleAmount = useBottleAmount();
	if (!session) return null;

	const { duration, overnight, time } = describe(session);
	const isBottle = session.type === 'bottle';
	const contents = !isBottle
		? undefined
		: session.contents === 'breastMilk'
			? fbs('Breast milk', 'What a bottle contained: pumped breast milk')
			: session.contents === 'formula'
				? fbs('Formula', 'What a bottle contained: formula')
				: session.contents === 'mixed'
					? fbs(
							'Breast milk and formula',
							'What a bottle contained: breast milk mixed with formula',
						)
					: undefined;
	const amount =
		isBottle && session.amount
			? bottleAmount.format(session.amount)
			: undefined;

	return (
		<HistoryRow
			details={[amount, contents, duration]
				.filter((part) => part !== undefined)
				.map(String)
				.join(', ')}
			location={{
				latitude: session.locationLatitude,
				longitude: session.locationLongitude,
			}}
			notes={notesOf(session, overnight)}
			onDelete={onDelete}
			onEdit={() => onEdit(session)}
			testId="feeding-history-entry"
			tile={isBottle ? <Milk className="size-5" /> : sideLetter(session.breast)}
			time={time}
			title={
				isBottle ? (
					<fbt desc="Label indicating a feeding was done with a bottle">
						Bottle
					</fbt>
				) : session.breast === 'left' ? (
					<fbt desc="Label indicating a feeding was done with the left breast">
						Left Breast
					</fbt>
				) : (
					<fbt desc="Label indicating a feeding was done with the right breast">
						Right Breast
					</fbt>
				)
			}
			tone={isBottle ? 'bottle' : session.breast}
		/>
	);
}

function PumpingEntry({
	onDelete,
	onEdit,
	sessionId,
}: {
	onDelete: () => void;
	onEdit: (session: PumpingSession) => void;
	sessionId: string;
}) {
	const session = usePumpingSession(sessionId);
	const describe = useSessionText();
	const amount = useBottleAmount();
	if (!session) return null;

	const { duration, overnight, time } = describe(session);
	return (
		<HistoryRow
			details={[
				session.amount ? amount.format(session.amount) : undefined,
				duration,
			]
				.filter((part) => part !== undefined)
				.join(', ')}
			notes={notesOf(session, overnight)}
			onDelete={onDelete}
			onEdit={() => onEdit(session)}
			outline
			testId="pumping-history-entry"
			tile={<Droplet className="size-5" />}
			time={time}
			title={
				session.side === 'left' ? (
					<fbt desc="Title of a history entry for pumping the left breast">
						Pumped left
					</fbt>
				) : (
					<fbt desc="Title of a history entry for pumping the right breast">
						Pumped right
					</fbt>
				)
			}
			tone={session.side}
		/>
	);
}

/** Only the feeds of the selected child. This list always uses the same row hook. */
export function CareFeedingHistory({
	children,
	enabled,
}: {
	children: ReactNode;
	enabled: boolean;
}) {
	const [editing, setEditing] = useState<FeedingSession>();
	const [deleting, setDeleting] = useState<string>();
	const remove = useRemoveFeedingSession();
	const { dateKeys, indexId } = useFeedingSessionsByDate();
	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({ baseUrl: '/feeding', dateKeys });

	return (
		<>
			{enabled && (
				<section className="space-y-1">
					{children}
					<div className={styles.history}>
						<HistoryFilterIndicator {...historyFilterIndicatorProps} />
						<IndexedHistoryList {...indexedHistoryListProps} indexId={indexId}>
							{(id) => (
								<FeedingEntry
									onDelete={() => setDeleting(id)}
									onEdit={setEditing}
									sessionId={id}
								/>
							)}
						</IndexedHistoryList>
					</div>
				</section>
			)}
			{editing && (
				<EditFeeding
					feeding={editing}
					key={editing.id}
					onClose={() => setEditing(undefined)}
				/>
			)}
			{deleting && (
				<DeleteEntryDialog
					entry={deleting}
					onClose={() => setDeleting(undefined)}
					onDelete={remove}
				/>
			)}
		</>
	);
}

/** Pumping history is independent of the child being browsed. */
export function CarePumpingHistory() {
	const [editing, setEditing] = useState<PumpingSession>();
	const [deleting, setDeleting] = useState<string>();
	const remove = useRemovePumpingSession();
	const upsert = useUpsertPumpingSession();
	const { dateKeys, indexId } = usePumpingSessionsByDate();
	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({ baseUrl: '/feeding', dateKeys });

	return (
		<div className={styles.history}>
			<HistoryFilterIndicator
				{...historyFilterIndicatorProps}
				baseUrl={careFeedingHref('pumping')}
				color={null}
				eventTitle={null}
			/>
			<IndexedHistoryList
				{...indexedHistoryListProps}
				indexId={indexId}
				useRowIds={useHouseholdPumpingRowIds}
			>
				{(id) => (
					<PumpingEntry
						onDelete={() => setDeleting(id)}
						onEdit={setEditing}
						sessionId={id}
					/>
				)}
			</IndexedHistoryList>
			{editing && (
				<CarePumpingForm
					onClose={() => setEditing(undefined)}
					onSave={upsert}
					session={editing}
				/>
			)}
			{deleting && (
				<DeleteEntryDialog
					entry={deleting}
					onClose={() => setDeleting(undefined)}
					onDelete={remove}
				/>
			)}
		</div>
	);
}

function EditFeeding({
	feeding,
	onClose,
}: {
	feeding: FeedingSession;
	onClose: () => void;
}) {
	const owner = feeding.profileId;
	const [profileId, setProfileId] = useState(owner ?? '');
	const upsert = useUpsertFeedingSessionForProfile();
	const runningId = useCell(
		TABLE_IDS.ACTIVE_SESSIONS,
		getFeedingTimerRowId(owner ?? ''),
		'sessionId',
	);
	return (
		<CareFeedingForm
			draft={{
				feature: 'trackFeeding',
				id: profileId,
				// A resumed feed stays with the child its timer runs for.
				onChange: owner && runningId !== feeding.id ? setProfileId : undefined,
				originalId: owner,
			}}
			feeding={feeding}
			onClose={onClose}
			onSave={(updated) => (owner ? upsert(updated, profileId, owner) : false)}
		/>
	);
}
