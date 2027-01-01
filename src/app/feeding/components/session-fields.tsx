import type { ReactNode } from 'react';
import type { FieldErrors, UseFormRegisterReturn } from 'react-hook-form';
import type { FeedingSession } from '@/types/feeding';
import type { SessionFormValues } from '@/types/session-form';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getFeedingDurationInSeconds } from '@/types/feeding';
import { dateToDateInputValue } from '@/utils/date-to-date-input-value';
import { dateToTimeInputValue } from '@/utils/date-to-time-input-value';

export function sessionDefaults(
	session?: Pick<FeedingSession, 'startTime' | 'endTime' | 'notes'>,
) {
	const start = session?.startTime ?? new Date();
	return {
		date: dateToDateInputValue(start),
		duration: session
			? Math.round(getFeedingDurationInSeconds(session) / 60).toString()
			: '',
		notes: session?.notes ?? '',
		time: dateToTimeInputValue(start),
	};
}

export function SessionFooter({
	className,
	disabled,
	onClose,
	saveLabel,
}: {
	className: string;
	disabled: boolean;
	onClose: () => void;
	saveLabel?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap justify-end gap-2 mt-6">
			<Button
				className={saveLabel ? 'min-h-11' : undefined}
				onClick={onClose}
				type="button"
				variant="outline"
			>
				<fbt common>Cancel</fbt>
			</Button>
			<Button
				className={saveLabel ? `min-h-11 ${className}` : className}
				data-testid="save-button"
				disabled={disabled}
				type="submit"
			>
				{saveLabel ?? <fbt common>Save</fbt>}
			</Button>
		</div>
	);
}

export function SessionFields({
	children,
	errors,
	id = 'edit',
	placeholder,
	register,
}: {
	children: ReactNode;
	errors: FieldErrors<SessionFormValues>;
	id?: string;
	placeholder?: string;
	register: <K extends keyof SessionFormValues>(
		name: K,
	) => UseFormRegisterReturn<K>;
}) {
	return (
		<>
			<DateTimeInputs<SessionFormValues>
				dateField="date"
				dateLabel={<fbt desc="Label for a date input">Date</fbt>}
				errors={errors}
				register={register}
				timeField="time"
				timeLabel={
					<fbt desc="Label for a time input that sets the starting time of a feeding session">
						Start Time
					</fbt>
				}
			/>

			<div className="space-y-2">
				<Label htmlFor={`${id}-duration`}>
					<fbt desc="Label for a number input that sets the duration of a feeding session in minutes">
						Duration (minutes)
					</fbt>
				</Label>
				<Input
					aria-invalid={!!errors.duration}
					id={`${id}-duration`}
					min="0"
					type="number"
					{...register('duration')}
				/>
				{errors.duration && (
					<p className="text-sm text-destructive" role="alert">
						<fbt desc="Validation message for an invalid session duration">
							Enter a valid duration.
						</fbt>
					</p>
				)}
			</div>

			{children}
			<div className="space-y-2">
				<Label htmlFor={`${id}-notes`}>
					<fbt desc="Label for a textbox to note any notes">Notes</fbt>
				</Label>
				<Textarea
					id={`${id}-notes`}
					placeholder={placeholder}
					{...register('notes')}
				/>
			</div>
		</>
	);
}
