import { isSameDay } from 'date-fns';
import HistoryEntryCard from '@/components/history-entry-card';
import { BREAST_COLORS } from '@/constants/colors';
import { usePumpingSession } from '@/hooks/use-pumping-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { formatEntryTime } from '@/utils/format-history-date';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import PumpingSideLabel from './pumping-side-label';

interface PumpingHistoryEntryProps {
	flat?: boolean;
	onDelete: (sessionId: string) => void;
	onEdit: (sessionId: string) => void;
	sessionId: string;
}

export default function PumpingHistoryEntry({
	flat = false,
	onDelete,
	onEdit,
	sessionId,
}: PumpingHistoryEntryProps) {
	const session = usePumpingSession(sessionId);
	const [timeFormat] = useTimeFormat();
	const amount = useBottleAmount();

	if (!session) return null;

	const durationInSeconds = getFeedingDurationInSeconds(session);
	const crossesMidnight = !isSameDay(
		new Date(session.startTime),
		new Date(session.endTime),
	);

	return (
		<HistoryEntryCard
			accentColor={flat ? undefined : BREAST_COLORS[session.side]}
			className={
				flat
					? 'rounded-none border-0 border-b px-0 py-2 shadow-none [&_[data-testid=history-entry-actions]]:size-11'
					: undefined
			}
			data-testid="pumping-history-entry"
			formattedTime={
				<span>
					{formatEntryTime(
						session.startTime,
						timeFormat === '24h' ? 'HH:mm' : 'p',
					)}
				</span>
			}
			header={
				<span>
					<fbt desc="Header of a pumping session in the history, followed by the side that was pumped">
						Pumped
					</fbt>{' '}
					· <PumpingSideLabel side={session.side} />
				</span>
			}
			onDelete={() => onDelete(session.id)}
			onEdit={() => onEdit(session.id)}
		>
			<div className="text-sm space-y-1">
				{session.amount && (
					<p className="font-medium">{amount.format(session.amount)}</p>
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
						<fbt desc="A note describing that the pumping session crosses midnight">
							This session crosses midnight
						</fbt>
					</p>
				)}
			</div>
		</HistoryEntryCard>
	);
}
