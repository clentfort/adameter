import type { BottleContents, BottleFeedingSession } from '@/types/feeding';
import { format } from 'date-fns';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	useFeedingSession,
	useRemoveFeedingSession,
	useUpsertFeedingSession,
} from '@/hooks/use-feeding-sessions';
import { useTimeFormat } from '@/hooks/use-time-format';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { formatDurationAbbreviated } from '@/utils/format-duration-abbreviated';
import { useBottleAmount } from '../hooks/use-bottle-amount';
import BottleContentsPicker from './bottle-contents-picker';

interface BottleFinishDialogProps {
	onClose: () => void;
	sessionId: string;
}

/**
 * Shown after a bottle was stopped. The bottle is already saved; this adds
 * what was in it and how much was drunk.
 */
export default function BottleFinishDialog({
	onClose,
	sessionId,
}: BottleFinishDialogProps) {
	const session = useFeedingSession(sessionId);
	if (!session || session.type !== 'bottle') return null;

	return <BottleFinishForm onClose={onClose} session={session} />;
}

function BottleFinishForm({
	onClose,
	session,
}: {
	onClose: () => void;
	session: BottleFeedingSession;
}) {
	const upsertFeedingSession = useUpsertFeedingSession();
	const removeFeedingSession = useRemoveFeedingSession();
	const bottleAmount = useBottleAmount();
	const [timeFormat] = useTimeFormat();
	const [contents, setContents] = useState<BottleContents>(session.contents);
	const [amount, setAmount] = useState(bottleAmount.toInput(session.amount));
	const [hasDuration, setHasDuration] = useState(
		getFeedingDurationInSeconds(session) > 0,
	);

	const timePattern = timeFormat === '24h' ? 'HH:mm' : 'p';
	const durationInSeconds = getFeedingDurationInSeconds(session);

	const save = () => {
		upsertFeedingSession({
			...session,
			amount: bottleAmount.fromInput(amount),
			contents,
			endTime: hasDuration ? session.endTime : session.startTime,
		});
		onClose();
	};

	const discard = () => {
		removeFeedingSession(session.id);
		onClose();
	};

	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open={true}>
			<DialogContent className="sm:max-w-[425px]">
				<DialogHeader>
					<DialogTitle>
						<fbt desc="Title of the dialog shown after a bottle feeding was stopped">
							Bottle done
						</fbt>
					</DialogTitle>
					<DialogDescription className="flex items-center justify-between gap-2">
						<span>
							{format(session.startTime, timePattern)}
							{hasDuration && (
								<>
									{' – '}
									{format(session.endTime, timePattern)}
									{' · '}
									{formatDurationAbbreviated(durationInSeconds)}
								</>
							)}
						</span>
						{durationInSeconds > 0 && (
							<Button
								aria-pressed={!hasDuration}
								onClick={() => setHasDuration(!hasDuration)}
								size="sm"
								type="button"
								variant="outline"
							>
								<fbt desc="Toggle to save a bottle feeding without a duration, e.g. when the timer was not stopped in time">
									No duration
								</fbt>
							</Button>
						)}
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4 py-2">
					<div className="space-y-2">
						<Label>
							<fbt desc="Label for choosing what a bottle contained, the choice is optional">
								What was in it? (optional)
							</fbt>
						</Label>
						<BottleContentsPicker onChange={setContents} value={contents} />
					</div>

					<div className="space-y-2">
						<Label htmlFor="bottle-amount">
							{bottleAmount.isImperial ? (
								<fbt desc="Label for an optional input of how much a baby drank from a bottle in fluid ounces">
									Amount drunk in fl oz (optional)
								</fbt>
							) : (
								<fbt desc="Label for an optional input of how much a baby drank from a bottle in millilitres">
									Amount drunk in ml (optional)
								</fbt>
							)}
						</Label>
						<Input
							id="bottle-amount"
							inputMode="decimal"
							min="0"
							onChange={(event) => setAmount(event.target.value)}
							step={bottleAmount.isImperial ? '0.1' : '1'}
							type="number"
							value={amount}
						/>
					</div>
				</div>

				<DialogFooter className="flex-col gap-2 sm:flex-col">
					<Button className="h-12" onClick={save} type="button">
						<fbt common>Save</fbt>
					</Button>
					<Button
						className="h-11 text-destructive"
						onClick={discard}
						type="button"
						variant="ghost"
					>
						<fbt desc="Button that deletes a bottle feeding that was just stopped">
							Discard feeding
						</fbt>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
