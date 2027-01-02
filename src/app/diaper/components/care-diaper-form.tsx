import type { ReactNode } from 'react';
import type { CareDraftChild } from '@/components/care/care-dialog';
import type { DiaperChange } from '@/types/diaper';
import { CareDialog } from '@/components/care/care-dialog';
import { ChoiceToggle } from '@/components/care/choice';
import { DateTimeInputs } from '@/components/form/date-time-inputs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useGetLatestDiaperChangeForProfile } from '@/hooks/use-diaper-changes';
import { useDiaperForm } from '../hooks/use-diaper-form';
import { CareProductPicker } from './care-product-picker';

const ROWS = [
	{ id: 'diaper', stool: 'containsStool', urine: 'containsUrine' },
	{ id: 'potty', stool: 'pottyStool', urine: 'pottyUrine' },
] as const;

export default function CareDiaperForm({
	change,
	draft,
	onClose,
	onSave,
	presetDiaperProductId,
	presetType,
}: {
	change?: DiaperChange;
	draft: CareDraftChild;
	onClose: () => void;
	onSave: (change: DiaperChange) => boolean;
	presetDiaperProductId?: string;
	presetType?: 'stool' | 'urine';
}) {
	const getLatestForProfile = useGetLatestDiaperChangeForProfile();
	const {
		form,
		handleSave,
		isImperial,
		isTemperatureAbnormal,
		saveFailed,
		setSaveFailed,
	} = useDiaperForm({
		change,
		onClose,
		onSave,
		presetDiaperProductId,
		presetType,
		retainDraft: true,
	});
	const { formState, register, setValue, watch } = form;
	const values = watch();

	const changeChild = (id: string) => {
		if (id === draft.id) return;
		// The diaper follows the child; everything else was entered by hand.
		setValue(
			'diaperProductId',
			(id === draft.originalId
				? change?.diaperProductId
				: getLatestForProfile(id)?.diaperProductId) ?? '',
			{ shouldValidate: true },
		);
		setSaveFailed(false);
		draft.onChange?.(id);
	};

	const labels: Record<(typeof ROWS)[number]['id'], ReactNode> = {
		diaper: (
			<fbt desc="Label for the diaper row in the contents matrix">Diaper</fbt>
		),
		potty: (
			<fbt desc="Label for the potty row in the contents matrix">Potty</fbt>
		),
	};

	return (
		<CareDialog
			draft={draft}
			form={form}
			onChildChange={changeChild}
			onClose={onClose}
			onSave={handleSave}
			saveFailed={saveFailed}
			title={
				change ? (
					<fbt desc="Title of the dialog to edit a diaper entry, followed by the child's name">
						Edit diaper for
					</fbt>
				) : (
					<fbt desc="Title of the dialog to add a diaper entry, followed by the child's name">
						Diaper for
					</fbt>
				)
			}
		>
			<div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
				{ROWS.map((row) => (
					<div
						aria-labelledby={`care-${row.id}`}
						className="contents"
						key={row.id}
						role="group"
					>
						<span className="pr-2 text-sm font-medium" id={`care-${row.id}`}>
							{labels[row.id]}
						</span>
						<ChoiceToggle
							onToggle={() =>
								setValue(row.urine, !values[row.urine], {
									shouldValidate: true,
								})
							}
							pressed={values[row.urine]}
							testId={`toggle-${row.id}-urine`}
							tone="urine"
						>
							<span aria-hidden="true">💧</span>
							<fbt desc="Urine column header">Urine</fbt>
						</ChoiceToggle>
						<ChoiceToggle
							onToggle={() =>
								setValue(row.stool, !values[row.stool], {
									shouldValidate: true,
								})
							}
							pressed={values[row.stool]}
							testId={`toggle-${row.id}-stool`}
							tone="stool"
						>
							<span aria-hidden="true">💩</span>
							<fbt desc="Stool column header">Stool</fbt>
						</ChoiceToggle>
					</div>
				))}
			</div>

			<CareProductPicker
				currentProductId={
					draft.id === draft.originalId ? change?.diaperProductId : undefined
				}
				key={draft.id}
				onChange={(id) =>
					setValue('diaperProductId', id, { shouldValidate: true })
				}
				profileId={draft.id}
				value={values.diaperProductId ?? ''}
			/>

			<DateTimeInputs
				dateField="date"
				errors={formState.errors}
				register={register}
				timeField="time"
			/>

			<div className="flex min-h-8 items-center justify-between">
				<Label className="min-h-8 flex-1" htmlFor="care-leakage">
					<fbt desc="Label for a switch button that indicates that a diaper has leaked">
						Diaper leaked
					</fbt>
				</Label>
				<Switch
					checked={values.leakage}
					id="care-leakage"
					onCheckedChange={(checked) =>
						setValue('leakage', checked, { shouldValidate: true })
					}
				/>
			</div>

			<div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-1.5">
				<div className="space-y-2">
					<Label htmlFor="care-temperature">
						{isImperial ? (
							<fbt desc="Short label of the body temperature input in degree Fahrenheit">
								Temp. (°F)
							</fbt>
						) : (
							<fbt desc="Short label of the body temperature input in degree Celsius">
								Temp. (°C)
							</fbt>
						)}
					</Label>
					<Input
						aria-invalid={isTemperatureAbnormal}
						id="care-temperature"
						inputMode="decimal"
						step="0.1"
						type="number"
						{...register('temperature')}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="care-notes">
						<fbt desc="Label for a textbox to note any notes">Notes</fbt>
					</Label>
					<Textarea
						className="field-sizing-fixed resize-none py-2.5"
						id="care-notes"
						rows={1}
						{...register('notes')}
					/>
				</div>
				{isTemperatureAbnormal && (
					<p className="col-span-2 text-sm text-destructive">
						{isImperial ? (
							<fbt desc="A warning that the temperature is outside the normal range (Fahrenheit)">
								Warning: Temperature outside normal range (97.7°F - 99.5°F)
							</fbt>
						) : (
							<fbt desc="A warning that the temperature is outside the normal range">
								Warning: Temperature outside normal range (36.5°C - 37.5°C)
							</fbt>
						)}
					</p>
				)}
			</div>
		</CareDialog>
	);
}
