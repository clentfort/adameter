import type { FormEvent } from 'react';
import type { Profile } from '@/types/profile';
import type { StatisticsExclusion } from '@/types/statistics-exclusion';
import { parseISO } from 'date-fns';
import { fbs } from 'fbtee';
import { CalendarMinus } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/i18n-context';
import {
	statisticsExclusionCategorySchema,
	statisticsExclusionDataSchema,
} from '@/types/statistics-exclusion';
import {
	useRemoveStatisticsExclusion,
	useUpsertStatisticsExclusion,
} from '../hooks/use-statistics-exclusions';

const categories = statisticsExclusionCategorySchema.options;

function categoryLabel(category: StatisticsExclusion['category']) {
	switch (category) {
		case 'both':
			return fbs(
				'Feeding, diapers & potty',
				'Exclude days from both kinds of tracker statistics',
			);
		case 'diaper':
			return fbs(
				'Diapers & potty',
				'Exclude days from only diaper and potty statistics',
			);
		case 'feeding':
			return fbs('Feeding only', 'Exclude days from only feeding statistics');
	}
}

interface StatisticsExclusionsProps {
	exclusions: readonly StatisticsExclusion[];
	profile: Profile;
}

export default function StatisticsExclusions({
	exclusions,
	profile,
}: StatisticsExclusionsProps) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<div className="-mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
				<DialogTrigger render={<Button variant="outline" />}>
					<CalendarMinus aria-hidden="true" />
					<fbt desc="Button to open the statistics date exclusions dialog">
						Exclude days
					</fbt>
				</DialogTrigger>
				{exclusions.length > 0 && (
					<span className="text-sm text-muted-foreground" role="status">
						<fbt desc="Number of saved date exclusions for this child">
							Excluded periods:{' '}
							<fbt:param name="count">{exclusions.length}</fbt:param>
						</fbt>
					</span>
				)}
			</div>
			<DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto">
				<DialogHeader>
					<DialogTitle className="pr-6 text-base">
						<fbt desc="Title of the dialog to exclude dates from statistics">
							Exclude days from statistics
						</fbt>
					</DialogTitle>
					<DialogDescription>
						{profile.name ? (
							<fbt desc="Explain that marked dates only affect the named child's statistics">
								Skip days when{' '}
								<fbt:param name="child">{profile.name}</fbt:param>’s log is
								incomplete. All entries stay in the log.
							</fbt>
						) : (
							<fbt desc="Explain why to exclude days and that entries are kept">
								Skip days with incomplete tracking. All entries stay in the log.
							</fbt>
						)}
					</DialogDescription>
				</DialogHeader>
				{open && (
					<StatisticsExclusionForm
						birthday={profile.dob ?? profile.birthday}
						exclusions={exclusions}
					/>
				)}
				{exclusions.length > 0 && <SavedExclusions exclusions={exclusions} />}
			</DialogContent>
		</Dialog>
	);
}

function StatisticsExclusionForm({
	birthday,
	exclusions,
}: {
	birthday?: string;
	exclusions: readonly StatisticsExclusion[];
}) {
	const formId = useId();
	const [from, setFrom] = useState('');
	const [to, setTo] = useState('');
	const [category, setCategory] =
		useState<StatisticsExclusion['category']>('both');
	const [error, setError] = useState<'date' | 'duplicate' | null>(null);
	const upsert = useUpsertStatisticsExclusion();
	const birthDate = statisticsExclusionDataSchema.safeParse({
		category,
		from: birthday,
		to: birthday,
	}).data?.from;

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = statisticsExclusionDataSchema.safeParse({
			category,
			from,
			to: to || from,
		});
		if (!parsed.success) {
			setError('date');
			return;
		}
		if (
			exclusions.some(
				(saved) =>
					saved.from === parsed.data.from &&
					saved.to === parsed.data.to &&
					saved.category === category,
			)
		) {
			setError('duplicate');
			return;
		}
		upsert({ ...parsed.data, id: nanoid() });
		setFrom('');
		setTo('');
		setError(null);
		toast.success(
			fbs(
				'Exclusion saved.',
				'Confirmation after saving a statistics exclusion',
			),
		);
	}

	return (
		<form className="space-y-3" onSubmit={submit}>
			<div className="grid grid-cols-2 gap-3">
				<div className="min-w-0 space-y-1.5">
					<Label htmlFor={`${formId}-from`}>
						<fbt desc="First date to skip in a statistics exclusion">
							First day
						</fbt>
					</Label>
					<Input
						id={`${formId}-from`}
						onChange={(event) => {
							setFrom(event.target.value);
							setError(null);
						}}
						required
						type="date"
						value={from}
					/>
				</div>
				<div className="min-w-0 space-y-1.5">
					<Label htmlFor={`${formId}-to`}>
						<fbt desc="Optional inclusive end date for a statistics exclusion">
							Last day (optional)
						</fbt>
					</Label>
					<Input
						id={`${formId}-to`}
						onChange={(event) => {
							setTo(event.target.value);
							setError(null);
						}}
						type="date"
						value={to}
					/>
				</div>
			</div>
			{birthDate && (
				<Button
					className="h-8 p-0"
					onClick={() => {
						setFrom(birthDate);
						setTo('');
						setError(null);
					}}
					size="sm"
					type="button"
					variant="link"
				>
					<fbt desc="Fill the exclusion form with the child's date of birth">
						Use date of birth
					</fbt>
				</Button>
			)}
			<div className="space-y-1.5">
				<Label htmlFor={`${formId}-category`}>
					<fbt desc="Choose which statistics to exclude the dates from">
						Exclude from
					</fbt>
				</Label>
				<select
					className="h-9 w-full rounded-md border border-input bg-background px-2.5 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
					id={`${formId}-category`}
					onChange={(event) => {
						const result = statisticsExclusionCategorySchema.safeParse(
							event.target.value,
						);
						if (result.success) setCategory(result.data);
						setError(null);
					}}
					value={category}
				>
					{categories.map((option) => (
						<option key={option} value={option}>
							{categoryLabel(option)}
						</option>
					))}
				</select>
			</div>
			{error && (
				<p className="text-sm text-destructive" role="alert">
					{error === 'date' ? (
						<fbt desc="Error when the end of an exclusion period is before its start">
							Choose a last day on or after the first day.
						</fbt>
					) : (
						<fbt desc="Error when an identical statistics exclusion already exists">
							This period is already excluded from those statistics.
						</fbt>
					)}
				</p>
			)}
			<div className="flex justify-end">
				<Button type="submit">
					<fbt desc="Apply the selected days to statistics exclusions">
						Save exclusion
					</fbt>
				</Button>
			</div>
		</form>
	);
}

function SavedExclusions({
	exclusions,
}: {
	exclusions: readonly StatisticsExclusion[];
}) {
	const { locale } = useLanguage();
	const remove = useRemoveStatisticsExclusion();
	const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
	const listId = useId();
	return (
		<section aria-labelledby={listId} className="space-y-2 border-t pt-4">
			<h3 className="font-medium" id={listId}>
				<fbt desc="Heading of the list of existing exclusions">
					Excluded periods
				</fbt>
			</h3>
			<ul className="divide-y">
				{exclusions.map(({ category, from, id, to }) => (
					<li
						className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2"
						key={id}
					>
						<div id={`${listId}-${id}`}>
							<p className="font-medium tabular-nums">
								{from === to
									? format.format(parseISO(from))
									: format.formatRange(parseISO(from), parseISO(to))}
							</p>
							<p className="text-xs text-muted-foreground">
								{categoryLabel(category)}
							</p>
						</div>
						<Button
							aria-describedby={`${listId}-${id}`}
							onClick={() => remove(id)}
							size="sm"
							type="button"
							variant="outline"
						>
							<fbt desc="Remove a statistics exclusion and include the period again">
								Include again
							</fbt>
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
