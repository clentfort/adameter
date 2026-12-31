import type { Recap } from './recap';
import type { StoryPage } from './slides';
import { fbs } from 'fbtee';
import { ArrowLeft, ArrowRight, RotateCcw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
	DialogClose,
	DialogContent,
	DialogTitle,
} from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/i18n-context';
import { Art } from './art';
import { Quiz } from './quiz';
import { YEAR } from './recap';
import { makeSlides } from './slides';
import styles from './wrapped.module.css';

export function Story({ recap }: { recap: Recap }) {
	const { locale } = useLanguage();
	const slides = makeSlides(recap, locale);
	const [index, setIndex] = useState(0);
	const dialog = useRef<HTMLDivElement>(null);
	const touch = useRef<{ x: number; y: number } | null>(null);
	const last = index === slides.length - 1;
	const [answers, setAnswers] = useState<
		Partial<Record<'day' | 'month', Date>>
	>({});
	const slide = slides[index];
	const go = (delta: number) =>
		setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + delta)));
	return (
		<DialogContent
			className={styles.story}
			data-color={index % 4}
			onKeyDown={(event) => {
				if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
				event.preventDefault();
				// A focused quiz answer disappears when we change slides.
				event.currentTarget.focus();
				go(event.key === 'ArrowRight' ? 1 : -1);
			}}
			ref={dialog}
			showCloseButton={false}
		>
			<header>
				<div aria-hidden="true" className={styles.progress}>
					{slides.map((_, i) => (
						<span key={i} style={{ opacity: i <= index ? 1 : 0.2 }} />
					))}
				</div>
				<div className="flex items-center justify-between">
					<DialogTitle className="font-extrabold text-base tracking-tight">
						<fbt desc="Wrapped story and invitation title">
							AdaMeter Wrapped 2026
						</fbt>
					</DialogTitle>
					<DialogClose aria-label={fbs('Close', 'Close Wrapped')}>
						<X />
					</DialogClose>
				</div>
			</header>
			<div
				aria-atomic="true"
				aria-live="polite"
				className="min-h-0 flex flex-col"
			>
				<article
					className={styles.page}
					key={index}
					onTouchEnd={(event) => {
						if (!touch.current) return;
						const t = event.changedTouches[0];
						const dx = t.clientX - touch.current.x;
						if (
							Math.abs(dx) > 50 &&
							Math.abs(dx) > Math.abs(t.clientY - touch.current.y) * 1.5
						)
							go(dx < 0 ? 1 : -1);
						touch.current = null;
					}}
					onTouchStart={(event) => {
						const t = event.touches[0];
						touch.current =
							event.touches.length === 1
								? { x: t.clientX, y: t.clientY }
								: null;
					}}
				>
					{'quiz' in slide ? (
						<Quiz
							guess={answers[slide.quiz.kind]}
							onGuess={(date) =>
								setAnswers({ ...answers, [slide.quiz.kind]: date })
							}
							question={slide.quiz}
						/>
					) : (
						<Stat slide={slide} />
					)}
				</article>
			</div>
			<footer>
				<button
					aria-label={fbs('Previous slide', 'Go back in Wrapped')}
					disabled={!index}
					onClick={() => go(-1)}
					type="button"
				>
					<ArrowLeft />
				</button>
				<span className="text-sm font-bold tabular-nums">
					{index + 1} / {slides.length}
				</span>
				{last && (
					<button
						aria-label={fbs('Play again', 'Replay Wrapped from the last slide')}
						onClick={() => {
							dialog.current?.focus();
							setIndex(0);
							setAnswers({});
						}}
						type="button"
					>
						<RotateCcw />
					</button>
				)}
				{last ? (
					<DialogClose className={styles.next}>
						<fbt desc="Finish the Wrapped story">Done</fbt>
					</DialogClose>
				) : (
					<button className={styles.next} onClick={() => go(1)} type="button">
						{index ? (
							<fbt desc="Next Wrapped slide">Next</fbt>
						) : (
							<fbt desc="Start Wrapped story">Let’s go</fbt>
						)}{' '}
						<ArrowRight />
					</button>
				)}
			</footer>
		</DialogContent>
	);
}

function Stat({ slide }: { slide: StoryPage }) {
	const { locale } = useLanguage();
	const { art, comparison, number, text, title } = slide;
	return (
		<div className="my-auto w-full">
			<div className={styles.art}>
				<Art art={art} />
			</div>
			<h2 className={number === undefined ? styles.headline : styles.metric}>
				{number !== undefined && (
					<>
						<strong>
							{number.toLocaleString(locale)}
							{slide.repetitions && '×'}
						</strong>{' '}
					</>
				)}
				{title}
			</h2>
			<p className={styles.text}>{text}</p>
			{comparison && (
				<div className={styles.bars}>
					{[comparison.previous, comparison.current].map((value, i) => (
						<div key={i}>
							<span>{YEAR - 1 + i}</span>
							<span className={styles.track}>
								<span
									style={{
										width: `${(value / Math.max(1, comparison.previous, comparison.current)) * 100}%`,
									}}
								/>
							</span>
							<strong>
								{value.toLocaleString(locale)}
								{i === 1 && comparison.previous > 0 && (
									<span className="font-medium">
										{' '}
										(
										{(value / comparison.previous - 1).toLocaleString(locale, {
											maximumFractionDigits: 1,
											signDisplay: 'exceptZero',
											style: 'percent',
										})}
										)
									</span>
								)}
							</strong>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
