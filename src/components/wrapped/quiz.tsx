import type { Question } from './questions';
import { Check, X } from 'lucide-react';
import { useLanguage } from '@/contexts/i18n-context';
import { feedingLabel } from './slides';
import styles from './wrapped.module.css';

function Timeline({
	label,
	times,
}: {
	label: React.ReactNode;
	times: number[];
}) {
	if (!times.length) return null;
	return (
		<div className="mt-3 font-bold">
			{label} × {times.length}
			<div aria-hidden="true" className={styles.timeline}>
				{times.map((minute, i) => (
					<i key={i} style={{ left: `${(minute / 1440) * 100}%` }} />
				))}
			</div>
		</div>
	);
}

export function Quiz({
	guess,
	onGuess,
	question,
}: {
	guess?: Date;
	onGuess: (date: Date) => void;
	question: Question;
}) {
	const { locale } = useLanguage();
	const format = (date: Date) =>
		date.toLocaleDateString(
			locale,
			question.kind === 'day'
				? { day: 'numeric', month: 'long' }
				: { month: 'long' },
		);
	return (
		<div className={styles.quiz}>
			<h2 className={styles.metric}>
				{question.kind === 'month' ? (
					<fbt desc="Wrapped quiz month question">
						Which month broke the record for entries?
					</fbt>
				) : (
					<fbt desc="Wrapped quiz daily timeline question">
						Which day looked like this?
					</fbt>
				)}
			</h2>
			{question.kind === 'day' && (
				<div className="mt-4">
					<Timeline
						label={<fbt desc="Wrapped timeline diaper row">Diaper changes</fbt>}
						times={question.day.diapers}
					/>
					<Timeline
						label={feedingLabel(question.day.bottles)}
						times={question.day.feeds}
					/>
					<div className="flex justify-between font-bold tabular-nums text-xs mt-1">
						{[0, 6, 12, 18, 24].map((hour) => (
							<span key={hour}>{String(hour).padStart(2, '0')}</span>
						))}
					</div>
				</div>
			)}
			<div className={styles.options}>
				{question.options.map((date) => {
					const correct = date === question.answer;
					return (
						<button
							aria-disabled={!!guess}
							aria-pressed={guess === date}
							data-correct={!!guess && correct}
							key={date.getTime()}
							onClick={() => {
								if (!guess) onGuess(date);
							}}
							type="button"
						>
							{guess && correct && <Check />}
							{guess === date && !correct && <X />}
							{format(date)}
						</button>
					);
				})}
			</div>
			<p className="min-h-16 text-base">
				{guess ? (
					<>
						<strong>
							{guess === question.answer ? (
								<fbt desc="Wrapped correct guess">
									Spot on! How do you remember that?
								</fbt>
							) : (
								<fbt desc="Wrapped wrong guess">
									Sleep deprivation is a perfectly good excuse.
								</fbt>
							)}
						</strong>{' '}
						{question.kind === 'month' ? (
							<fbt desc="Wrapped quiz peak month result">
								<fbt:param name="month">{format(question.answer)}</fbt:param>:{' '}
								<fbt:param name="count">
									{question.count.toLocaleString(locale)}
								</fbt:param>{' '}
								entries.
							</fbt>
						) : (
							<fbt desc="Wrapped quiz date result">
								It was{' '}
								<fbt:param name="date">{format(question.answer)}</fbt:param>.
							</fbt>
						)}
					</>
				) : (
					<fbt desc="Wrapped quiz hint">
						Take a guess. No peeking at your calendar!
					</fbt>
				)}
			</p>
		</div>
	);
}
