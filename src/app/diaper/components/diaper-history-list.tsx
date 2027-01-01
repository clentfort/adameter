import type { DiaperChange } from '@/types/diaper';
import { cn } from 'cn';
import { fbt } from 'fbtee';
import { useState } from 'react';
import { useCell, useStore } from 'tinybase/ui-react';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryEntryCard from '@/components/history-entry-card';
import HistoryFilterIndicator from '@/components/history-filter-indicator';
import IndexedHistoryList from '@/components/indexed-history-list';
import Markdown from '@/components/markdown';
import {
	useDiaperChange,
	useRemoveDiaperChange,
	useUpsertDiaperChange,
	useUpsertDiaperChangeForProfile,
} from '@/hooks/use-diaper-changes';
import { useHistoryDialog } from '@/hooks/use-history-dialog';
import { useHistoryRange } from '@/hooks/use-history-range';
import { useTimeFormat } from '@/hooks/use-time-format';
import { useDiaperChangesByDate } from '@/hooks/use-tinybase-indexes';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { formatEntryTime } from '@/utils/format-history-date';
import { celsiusToFahrenheit } from '@/utils/unit-conversions';
import { isAbnormalTemperature } from '../utils/is-abnormal-temperature';
import DiaperForm from './diaper-form';

function DiaperProductName({ productId }: { productId: string }) {
	const store = useStore()!;
	const productName = useCell(
		TABLE_IDS.DIAPER_PRODUCTS,
		productId,
		'name',
		store,
	);

	return typeof productName === 'string' && productName.length > 0 ? (
		<>{productName}</>
	) : (
		<>{fbt('Unknown Product', 'Label for missing product')}</>
	);
}

function DiaperHistoryEntry({
	changeId,
	flat,
	onDelete,
	onEdit,
}: {
	changeId: string;
	flat: boolean;
	onDelete: (changeId: string) => void;
	onEdit: (change: DiaperChange) => void;
}) {
	const change = useDiaperChange(changeId);
	const [unitSystem] = useUnitSystem();
	const [timeFormat] = useTimeFormat();
	const isImperial = unitSystem === 'imperial';

	if (!change) {
		return null;
	}

	const hasDiaper = change.containsUrine || change.containsStool;
	const hasPotty = change.pottyUrine || change.pottyStool;
	const isStool = change.containsStool || change.pottyStool;

	const accentColor = isStool
		? '#b45309' // amber-700
		: hasPotty && !hasDiaper
			? '#1d4ed8' // blue-700
			: '#a16207'; // yellow-700

	return (
		<HistoryEntryCard
			accentColor={flat ? undefined : accentColor}
			className={
				flat
					? 'rounded-none border-0 border-b px-0 py-2 shadow-none [&_[data-testid=history-entry-actions]]:size-11'
					: undefined
			}
			data-testid="diaper-history-entry"
			formattedTime={
				<div className="flex items-center gap-2">
					<span>
						{formatEntryTime(
							change.timestamp,
							timeFormat === '24h' ? 'HH:mm' : 'p',
						)}
					</span>
					{change.temperature && (
						<>
							<span className="mx-1">•</span>
							<div
								className={cn(
									'flex items-center gap-0.5',
									isAbnormalTemperature(change.temperature) &&
										'text-red-600 font-medium',
								)}
							>
								<span>🌡️</span>
								<span>
									{isImperial
										? `${celsiusToFahrenheit(change.temperature).toFixed(1)} °F`
										: `${change.temperature} °C`}
								</span>
							</div>
						</>
					)}
				</div>
			}
			header={
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
					{hasDiaper && (
						<div className="flex items-center gap-1">
							<span>👶</span>
							<span>
								{change.containsUrine && change.containsStool ? (
									<fbt desc="Urine and stool in diaper">Urine & Stool</fbt>
								) : change.containsUrine ? (
									<fbt desc="Urine in diaper">Urine</fbt>
								) : (
									<fbt desc="Stool in diaper">Stool</fbt>
								)}
							</span>
						</div>
					)}
					{hasPotty && (
						<div className="flex items-center gap-1">
							<span>🚽</span>
							<span>
								{change.pottyUrine && change.pottyStool ? (
									<fbt desc="Urine and stool in potty">Urine & Stool</fbt>
								) : change.pottyUrine ? (
									<fbt desc="Urine in potty">Urine</fbt>
								) : (
									<fbt desc="Stool in potty">Stool</fbt>
								)}
							</span>
						</div>
					)}
					{!hasDiaper && !hasPotty && (
						<div className="flex items-center gap-1">
							<span className="italic">
								<fbt desc="Dry diaper">Dry</fbt>
							</span>
						</div>
					)}
				</div>
			}
			location={{
				latitude: change.locationLatitude,
				longitude: change.locationLongitude,
			}}
			onDelete={() => onDelete(change.id)}
			onEdit={() => onEdit(change)}
		>
			<div className="text-sm space-y-1">
				{(change.diaperProductId || change.leakage) && (
					<div className="flex flex-wrap items-center gap-x-2">
						{change.diaperProductId && (
							<span className="font-medium">
								<DiaperProductName productId={change.diaperProductId} />
							</span>
						)}
						{change.diaperProductId && change.leakage && (
							<span className="text-muted-foreground">•</span>
						)}
						{change.leakage && (
							<p className="text-amber-600 font-medium">
								<fbt desc="Short information text that a diaper has leaked">
									leaked
								</fbt>
							</p>
						)}
					</div>
				)}
				{change.notes && (
					<Markdown className="text-sm text-muted-foreground">
						{change.notes}
					</Markdown>
				)}
			</div>
		</HistoryEntryCard>
	);
}

export default function DiaperHistoryList({
	flat = false,
	visible = true,
}: { flat?: boolean; visible?: boolean } = {}) {
	const [draftEdit, setDraftEdit] = useState<DiaperChange>();
	const { close, confirmDelete, dialog, edit } = useHistoryDialog();
	const removeDiaperChange = useRemoveDiaperChange();
	const upsertDiaperChange = useUpsertDiaperChange();
	const changeToEdit = useDiaperChange(
		dialog.type === 'edit' ? dialog.entry : undefined,
	);
	const { dateKeys, indexId } = useDiaperChangesByDate();

	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({
			baseUrl: '/diaper',
			dateKeys,
		});

	return (
		<>
			{visible && (
				<>
					<HistoryFilterIndicator {...historyFilterIndicatorProps} />

					<IndexedHistoryList {...indexedHistoryListProps} indexId={indexId}>
						{(changeId) => (
							<DiaperHistoryEntry
								changeId={changeId}
								flat={flat}
								key={changeId}
								onDelete={confirmDelete}
								onEdit={(entry) =>
									flat ? setDraftEdit(entry) : edit(entry.id)
								}
							/>
						)}
					</IndexedHistoryList>
				</>
			)}
			{draftEdit && (
				<CareDiaperEdit
					change={draftEdit}
					key={draftEdit.id}
					onClose={() => setDraftEdit(undefined)}
				/>
			)}
			{dialog.type === 'delete' && (
				<DeleteEntryDialog
					entry={dialog.entry}
					onClose={close}
					onDelete={removeDiaperChange}
				/>
			)}
			{changeToEdit && (
				<DiaperForm
					change={changeToEdit}
					onClose={close}
					onSave={upsertDiaperChange}
					title={
						<fbt desc="Title for the edit diaper entry dialog">
							Edit Diaper Entry
						</fbt>
					}
				/>
			)}
		</>
	);
}

function CareDiaperEdit({
	change,
	onClose,
}: {
	change: DiaperChange;
	onClose: () => void;
}) {
	const [profileId, setProfileId] = useState(change.profileId ?? '');
	const upsert = useUpsertDiaperChangeForProfile();
	return (
		<DiaperForm
			change={change}
			draft={{
				feature: 'trackDiapers',
				id: profileId,
				onChange: change.profileId ? setProfileId : undefined,
				originalId: change.profileId,
			}}
			onClose={onClose}
			onSave={(updated) =>
				change.profileId ? upsert(updated, profileId, change.profileId) : false
			}
			title={
				<fbt desc="Title for the edit diaper entry dialog">
					Edit Diaper Entry
				</fbt>
			}
		/>
	);
}
