import type { ReactNode } from 'react';
import type { Question } from './questions';
import type { Activity, Child, Comparison, Recap } from './recap';
import { fbt } from 'fbtee';
import { activityKeys } from './recap';

export type Illustration =
	'baby' | 'moon' | 'cake' | 'bottle' | 'tooth' | 'diaper' | 'star';
type Slide = { quiz: Question } | StoryPage;
export type StoryPage = {
	art: Illustration;
	comparison?: { current: number; previous: number };
	number?: number;
	repetitions?: boolean;
	text: ReactNode;
	title: ReactNode;
};

export function feedingLabel(bottles: number) {
	return bottles > 0
		? fbt('Feeding', 'Wrapped activity with bottle feeds')
		: fbt('Breastfeeding', 'Wrapped activity with only breast feeds');
}

function activitySlides({
	current: counts,
	previous,
}: Comparison): Record<Activity | 'night', StoryPage> {
	const bottles = counts.feeds ? counts.bottles : previous.bottles;
	return {
		diapers: {
			art: 'diaper',
			text: fbt(
				'That little strip of tape? You could fasten it in the dark. Probably did.',
				'Wrapped joke about changing diapers',
			),
			title:
				counts.diapers === 1
					? fbt('Diaper change', 'Wrapped singular diaper')
					: fbt('Diaper changes', 'Wrapped diaper count'),
		},
		events: {
			art: 'baby',
			text: fbt(
				'Some days deserve a bookmark. Especially when you can’t remember what day it is.',
				'Wrapped saved memories',
			),
			title:
				counts.events === 1
					? fbt('Event saved', 'Wrapped singular event')
					: fbt('Events saved', 'Wrapped recorded event count'),
		},
		feeds: {
			art: bottles ? 'bottle' : 'baby',
			repetitions: true,
			text: fbt(
				'The smallest restaurant in town. One item on the menu. Open all night.',
				'Wrapped joke about milk feeds',
			),
			title: feedingLabel(bottles),
		},
		growth: {
			art: 'star',
			text: fbt(
				'The tape measure knows why those pajamas suddenly have short sleeves.',
				'Wrapped joke about growing',
			),
			title:
				counts.growth === 1
					? fbt('Growth check', 'Wrapped singular growth check')
					: fbt('Growth checks', 'Wrapped growth measurement count'),
		},
		night: {
			art: 'moon',
			text: fbt(
				'Entries between midnight and 6 am. The moon would like to thank you for the company.',
				'Wrapped night shift hours and joke',
			),
			title: fbt('After midnight', 'Wrapped night shift title'),
		},
		pumping: {
			art: 'bottle',
			text: fbt(
				'The beat of the year: whirr, click, whirr. Each side gets its own solo.',
				'Wrapped joke explaining pumping counts',
			),
			title:
				counts.pumping === 1
					? fbt('Pumping session', 'Wrapped singular pumping session')
					: fbt('Pumping sessions', 'Wrapped pumping count by side'),
		},
		purchases: {
			art: 'diaper',
			text: fbt(
				'You went out for milk. You came home with a sofa-sized pack of diapers.',
				'Wrapped joke about diaper purchases',
			),
			title:
				counts.purchases === 1
					? fbt('Diaper purchase', 'Wrapped singular diaper purchase')
					: fbt('Diaper purchases', 'Wrapped recorded purchases'),
		},
		teeth: {
			art: 'tooth',
			text: fbt(
				'A tiny white tip poked through. Your fingers remember the rest.',
				'Wrapped joke about teething',
			),
			title:
				counts.teeth === 1
					? fbt('New tooth', 'Wrapped singular tooth')
					: fbt('New teeth', 'Wrapped tooth count'),
		},
	};
}

function compare(scope: Comparison, key: keyof Comparison['current']) {
	return { current: scope.current[key], previous: scope.previous[key] };
}

function day(date: Date, locale: string) {
	return date.toLocaleDateString(locale, { day: 'numeric', month: 'long' });
}

function milestone(
	{ age, date }: NonNullable<Child['birthday']>,
	locale: string,
) {
	if (age === 0)
		return (
			<fbt desc="Wrapped birth announcement">
				Born on <fbt:param name="date">{day(date, locale)}</fbt:param>. Tiny
				feet, big entrance!
			</fbt>
		);
	return (
		<fbt desc="Wrapped birthday with age and date">
			Birthday: <fbt:param name="date">{day(date, locale)}</fbt:param>. Candles
			on the cake: <fbt:param name="age">{age}</fbt:param>. Frosting everywhere.
		</fbt>
	);
}

function rankedActivities({ current }: Comparison) {
	return activityKeys
		.filter((key) => current[key] > 0)
		.sort((a, b) => current[b] - current[a]);
}

export function makeSlides(
	{ children, family, peak, quiz }: Recap,
	locale: string,
): Slide[] {
	const solo = children.length === 1 ? children[0] : undefined;
	const slides: Slide[] = [
		{
			art: 'baby',
			text: solo
				? fbt(
						'One tiny headliner. A whole year of greatest hits.',
						'Wrapped solo cover',
					)
				: fbt(
						'A family album where everyone gets a solo. Even the night shift.',
						'Wrapped family cover',
					),
			title: solo?.name || fbt('The whole crew', 'Wrapped family cover title'),
		},
	];
	if (solo?.birthday)
		slides.push({
			art: solo.birthday.age === 0 ? 'baby' : 'cake',
			text: milestone(solo.birthday, locale),
			title:
				solo.birthday.age === 0
					? fbt('Hello, world!', 'Wrapped birth title')
					: fbt('Make a wish!', 'Wrapped birthday title'),
		});
	const stats = activitySlides(family);
	if (family.current.total || family.previous.total) {
		slides.push({
			art: 'star',
			comparison: compare(family, 'total'),
			number: family.current.total,
			text: family.previous.total
				? fbt(
						'And that’s just what you logged. Nobody counted the cuddles.',
						'Wrapped total compared with last year',
					)
				: fbt(
						'No entries in 2025. This is where your album starts.',
						'Wrapped first year without previous entries',
					),
			title:
				family.current.total === 1
					? fbt('Entry', 'Wrapped singular entry')
					: fbt('Entries', 'Wrapped total entries'),
		});
	}
	if (quiz.day) slides.push({ quiz: quiz.day });
	for (const key of rankedActivities(family)) {
		slides.push({
			...stats[key],
			comparison: compare(family, key),
			number: family.current[key],
		});
	}
	for (const key of activityKeys) {
		if (!family.current[key] && family.previous[key])
			slides.push({
				...stats[key],
				comparison: compare(family, key),
				number: 0,
				text: fbt(
					'This track stayed on last year’s album. No entries this time.',
					'Wrapped category recorded only in 2025',
				),
			});
	}
	if (family.current.night)
		slides.push({
			...stats.night,
			comparison: compare(family, 'night'),
			number: family.current.night,
		});
	if (quiz.month) slides.push({ quiz: quiz.month });
	if (peak && peak.count > 1)
		slides.push({
			art: 'star',
			text: (
				<fbt desc="Wrapped busiest day">
					Your busiest day:{' '}
					<fbt:param name="entries">
						{peak.count.toLocaleString(locale)}
					</fbt:param>{' '}
					entries. Did anyone get to drink their coffee hot?
				</fbt>
			),
			title: day(peak.date, locale),
		});
	if (!solo) {
		children.forEach((child, index) => {
			const top = rankedActivities(child).at(0);
			if (!top && !child.birthday && !child.previous.total) return;
			const highlight = top ? activitySlides(child)[top] : undefined;
			slides.push({
				art: child.birthday
					? child.birthday.age === 0
						? 'baby'
						: 'cake'
					: (highlight?.art ?? 'star'),
				comparison:
					child.current.total || child.previous.total
						? compare(child, 'total')
						: undefined,
				text: (
					<>
						{child.birthday && (
							<span className="block mb-3">
								{milestone(child.birthday, locale)}
							</span>
						)}
						{top && highlight && (
							<span className="block font-bold">
								<fbt desc="Wrapped most frequent activity for a child">
									On repeat:{' '}
									<fbt:param name="activity">{highlight.title}</fbt:param> ×{' '}
									<fbt:param name="count">
										{child.current[top].toLocaleString(locale)}
									</fbt:param>
								</fbt>
							</span>
						)}
						{(child.current.total > 0 || child.previous.total > 0) && (
							<span className="block mt-4 text-sm">
								<fbt desc="Label for child comparison chart">Total entries</fbt>
							</span>
						)}
					</>
				),
				title: child.name || (
					<fbt desc="Wrapped unnamed child">
						Little star <fbt:param name="number">{index + 1}</fbt:param>
					</fbt>
				),
			});
		});
	}
	slides.push({
		art: 'baby',
		text: fbt(
			'For every song sung off-key, every lost sock found and every time you showed up. This applause is for you.',
			'Wrapped closing message for caregivers',
		),
		title: fbt('Take a bow!', 'Wrapped finale title'),
	});
	return slides;
}
