import { isSameDay } from 'date-fns';
import HistoryEntryCard from '@/components/history-entry-card';
import { PUMP_COLOR } from '@/constants/colors';
import { usePumpingSession } from '@/hooks/use-pumping-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { formatEntryTime } from '@/utils/format-history-date';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import PumpingSideLabel from './pumping-side-label';

interface PumpingHistoryEntryProps {
	onDelete: (sessionId: string) => void;
	onEdit: (sessionId: string) => void;
	sessionId: string;
}

export default function PumpingHistoryEntry({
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
	const { amountLeft, amountRight } = session;

	return (
		<HistoryEntryCard
			accentColor={PUMP_COLOR}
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
				{(amountLeft || amountRight) && (
					<p>
						{amountLeft && (
							<>
								<fbt desc="Short label for the amount pumped from the left breast">
									Left
								</fbt>{' '}
								<span className="font-medium">{amount.format(amountLeft)}</span>
							</>
						)}
						{amountLeft && amountRight && ' · '}
						{amountRight && (
							<>
								<fbt desc="Short label for the amount pumped from the right breast">
									Right
								</fbt>{' '}
								<span className="font-medium">
									{amount.format(amountRight)}
								</span>
							</>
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
						<fbt desc="A note describing that the pumping session crosses midnight">
							This session crosses midnight
						</fbt>
					</p>
				)}
			</div>
		</HistoryEntryCard>
	);
}
