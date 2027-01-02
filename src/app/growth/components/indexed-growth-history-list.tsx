'use client';

import type { GrowthMeasurement } from '@/types/growth';
import type { Tooth } from '@/types/teething';
import { fbs, fbt } from 'fbtee';
import { Suspense } from 'react';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryEntryCard from '@/components/history-entry-card';
import Markdown from '@/components/markdown';
import { useLanguage } from '@/contexts/i18n-context';
import {
	useGrowthMeasurement,
	useRemoveGrowthMeasurement,
	useUpsertGrowthMeasurement,
} from '@/hooks/use-growth-measurements';
import { useHistoryDialog } from '@/hooks/use-history-dialog';
import { useTooth, useUpsertTooth } from '@/hooks/use-teething';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { formatSectionDate } from '@/utils/format-history-date';
import { cmToInches, gramsToLbsOz } from '@/utils/unit-conversions';
import {
	useGrowthTimelineDateKeys,
	useGrowthTimelineItems,
} from '../hooks/use-growth-timeline';
import { clearToothEruption, getToothName } from '../utils/teething';
import MeasurementForm from './growth-form';
import {
	LazyCareGrowthForm,
	LazyCareTeethingForm,
} from './lazy-care-growth-forms';
import TeethingForm from './teething-form';

interface GrowthHistoryEntryProps {
	onDelete: (id: string) => void;
	onEdit: (measurement: GrowthMeasurement) => void;
	rowId: string;
}

function GrowthHistoryEntry({
	onDelete,
	onEdit,
	rowId,
}: GrowthHistoryEntryProps) {
	const measurement = useGrowthMeasurement(rowId);
	const { locale } = useLanguage();
	const [unitSystem] = useUnitSystem();
	const isImperial = unitSystem === 'imperial';

	if (!measurement) return null;

	const numberFormat = new Intl.NumberFormat(locale.replace('_', '-'), {
		maximumFractionDigits: 1,
	});

	function formatWeight(grams: number) {
		if (isImperial) {
			const { lbs, oz } = gramsToLbsOz(grams);
			return `${lbs} lbs ${numberFormat.format(oz)} oz`;
		}
		return `${numberFormat.format(grams)} g`;
	}

	function formatLength(cm: number) {
		if (isImperial) {
			return `${numberFormat.format(cmToInches(cm))} in`;
		}
		return `${numberFormat.format(cm)} cm`;
	}

	return (
		<HistoryEntryCard
			accentColor="#059669"
			data-testid="growth-history-entry"
			header={
				<div className="flex items-center gap-2">
					<span aria-hidden="true" role="img">
						📏
					</span>
					<fbt desc="Growth measurement entry title">Measurement</fbt>
				</div>
			}
			onDelete={() => onDelete(measurement.id)}
			onEdit={() => onEdit(measurement)}
		>
			<div className="flex flex-wrap gap-x-2 gap-y-1 text-sm items-center">
				{measurement.weight && (
					<div className="flex items-center gap-1">
						<span title={fbs('Weight', 'Weight tooltip')}>⚖️</span>
						<span>{formatWeight(measurement.weight)}</span>
					</div>
				)}
				{measurement.weight &&
					(measurement.height || measurement.headCircumference) && (
						<span className="text-muted-foreground">•</span>
					)}
				{measurement.height && (
					<div className="flex items-center gap-1">
						<span title={fbs('Height', 'Height tooltip')}>📏</span>
						<span>{formatLength(measurement.height)}</span>
					</div>
				)}
				{measurement.height && measurement.headCircumference && (
					<span className="text-muted-foreground">•</span>
				)}
				{measurement.headCircumference && (
					<div className="flex items-center gap-1">
						<span
							title={fbt(
								'Head Circumference',
								'Head circumference tooltip',
							).toString()}
						>
							🗣️
						</span>
						<span>{formatLength(measurement.headCircumference)}</span>
					</div>
				)}
			</div>
			{measurement.notes && (
				<Markdown className="text-sm text-muted-foreground mt-2">
					{measurement.notes}
				</Markdown>
			)}
		</HistoryEntryCard>
	);
}

interface TeethingHistoryEntryProps {
	onDelete: (tooth: Tooth) => void;
	onEdit: (tooth: Tooth) => void;
	rowId: string;
}

function TeethingHistoryEntry({
	onDelete,
	onEdit,
	rowId,
}: TeethingHistoryEntryProps) {
	const tooth = useTooth(rowId);

	if (!tooth || !tooth.date) return null;

	return (
		<HistoryEntryCard
			accentColor="#0284c7"
			header={
				<div className="flex items-center gap-2">
					<span aria-hidden="true" role="img">
						🦷
					</span>
					<fbt desc="Teething entry title">Teething</fbt>
				</div>
			}
			onDelete={() => onDelete(tooth)}
			onEdit={() => onEdit(tooth)}
		>
			<div className="space-y-1 text-sm">
				<p>
					<fbt desc="Tooth name and FDI id">
						<fbt:param name="toothName">
							{getToothName(tooth.toothId)}
						</fbt:param>{' '}
						(<fbt:param name="fdi">{tooth.toothId}</fbt:param>)
					</fbt>
				</p>
				{tooth.notes && (
					<Markdown className="text-muted-foreground mt-2">
						{tooth.notes}
					</Markdown>
				)}
			</div>
		</HistoryEntryCard>
	);
}

export default function IndexedGrowthHistoryList({
	preview = false,
}: {
	preview?: boolean;
}) {
	const { close, confirmDelete, dialog, edit } = useHistoryDialog<
		| { type: 'measurement'; value: GrowthMeasurement }
		| { type: 'tooth'; value: Tooth }
	>();
	const upsertGrowthMeasurement = useUpsertGrowthMeasurement();
	const removeGrowthMeasurement = useRemoveGrowthMeasurement();
	const upsertTooth = useUpsertTooth();

	const allDateKeys = useGrowthTimelineDateKeys();

	const emptyHistory = (
		<p className="text-muted-foreground text-center py-4">
			<fbt desc="Empty state message when no growth history is recorded">
				No history recorded yet.
			</fbt>
		</p>
	);
	if (!preview && allDateKeys.length === 0) return emptyHistory;

	const editTitle = (
		<fbt desc="Title for dialog to edit a growth measurement">
			Edit Growth Entry
		</fbt>
	);

	return (
		<>
			{allDateKeys.length === 0 ? (
				emptyHistory
			) : (
				<div className="space-y-6">
					{allDateKeys.map((dateKey) => (
						<DateSection
							dateKey={dateKey}
							key={dateKey}
							onMeasurementDelete={confirmDelete}
							onMeasurementEdit={(value) =>
								edit({ type: 'measurement', value })
							}
							onToothDelete={(tooth) => upsertTooth(clearToothEruption(tooth))}
							onToothEdit={(value) => edit({ type: 'tooth', value })}
						/>
					))}
				</div>
			)}

			{dialog.type === 'delete' && (
				<DeleteEntryDialog
					entry={dialog.entry}
					onClose={close}
					onDelete={removeGrowthMeasurement}
				/>
			)}
			{dialog.type === 'edit' &&
				(preview ? (
					<Suspense fallback={null}>
						{dialog.entry.type === 'measurement' ? (
							<LazyCareGrowthForm
								measurement={dialog.entry.value}
								onClose={close}
								title={editTitle}
							/>
						) : (
							<LazyCareTeethingForm
								onClose={close}
								tooth={dialog.entry.value}
							/>
						)}
					</Suspense>
				) : dialog.entry.type === 'measurement' ? (
					<MeasurementForm
						measurement={dialog.entry.value}
						onClose={close}
						onSave={upsertGrowthMeasurement}
						title={editTitle}
					/>
				) : (
					<TeethingForm
						onClose={close}
						onSave={upsertTooth}
						tooth={dialog.entry.value}
					/>
				))}
		</>
	);
}

interface DateSectionProps {
	dateKey: string;
	onMeasurementDelete: (id: string) => void;
	onMeasurementEdit: (measurement: GrowthMeasurement) => void;
	onToothDelete: (tooth: Tooth) => void;
	onToothEdit: (tooth: Tooth) => void;
}

function DateSection({
	dateKey,
	onMeasurementDelete,
	onMeasurementEdit,
	onToothDelete,
	onToothEdit,
}: DateSectionProps) {
	const interleaved = useGrowthTimelineItems(dateKey);

	return (
		<div className="space-y-4">
			<div className="bg-muted/50 px-4 py-2 rounded-md text-sm font-medium">
				{formatSectionDate(dateKey)}
			</div>
			{interleaved.map((item) =>
				item.type === 'growth' ? (
					<GrowthHistoryEntry
						key={item.id}
						onDelete={onMeasurementDelete}
						onEdit={onMeasurementEdit}
						rowId={item.id}
					/>
				) : (
					<TeethingHistoryEntry
						key={item.id}
						onDelete={onToothDelete}
						onEdit={onToothEdit}
						rowId={item.id}
					/>
				),
			)}
		</div>
	);
}
