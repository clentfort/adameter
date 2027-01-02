import type { ReactNode } from 'react';
import type { Tone } from '@/components/care/choice';
import type { DiaperChange } from '@/types/diaper';
import { useState } from 'react';
import { useCell } from 'tinybase/ui-react';
import styles from '@/components/care/care.module.css';
import { HistoryRow } from '@/components/care/history-row';
import DeleteEntryDialog from '@/components/delete-entry-dialog';
import HistoryFilterIndicator from '@/components/history-filter-indicator';
import IndexedHistoryList from '@/components/indexed-history-list';
import Markdown from '@/components/markdown';
import {
	useDiaperChange,
	useRemoveDiaperChange,
	useUpsertDiaperChangeForProfile,
} from '@/hooks/use-diaper-changes';
import { useHistoryRange } from '@/hooks/use-history-range';
import { useTimeFormat } from '@/hooks/use-time-format';
import { useDiaperChangesByDate } from '@/hooks/use-tinybase-indexes';
import { useUnitSystem } from '@/hooks/use-unit-system';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { formatEntryTime } from '@/utils/format-history-date';
import { celsiusToFahrenheit } from '@/utils/unit-conversions';
import { isAbnormalTemperature } from '../utils/is-abnormal-temperature';
import CareDiaperForm from './care-diaper-form';
import diaperStyles from './care-diaper-history.module.css';

function Contents({ stool, urine }: { stool?: boolean; urine?: boolean }) {
	return stool && urine ? (
		<fbt desc="Urine and stool in diaper">Urine & Stool</fbt>
	) : stool ? (
		<fbt desc="Stool in diaper">Stool</fbt>
	) : (
		<fbt desc="Urine in diaper">Urine</fbt>
	);
}

function getTile(change: DiaperChange): { tile: ReactNode; tone: Tone } {
	const stool = change.containsStool || change.pottyStool;
	const urine = change.containsUrine || change.pottyUrine;
	const tile =
		stool && urine ? (
			<span className={diaperStyles.splitTile}>
				<span>💧</span>
				<span>💩</span>
			</span>
		) : urine ? (
			'💧'
		) : stool ? (
			'💩'
		) : (
			'👶'
		);
	if (!change.containsStool && !change.containsUrine) {
		return { tile, tone: stool || urine ? 'potty' : 'dry' };
	}
	return { tile, tone: stool && urine ? 'both' : stool ? 'stool' : 'urine' };
}

function PottyContents({ change }: { change: DiaperChange }) {
	return (
		<fbt desc="Detail of a diaper entry where something also went into the potty">
			Potty:{' '}
			<fbt:param name="contents">
				<Contents stool={change.pottyStool} urine={change.pottyUrine} />
			</fbt:param>
		</fbt>
	);
}

function Entry({
	changeId,
	onDelete,
	onEdit,
}: {
	changeId: string;
	onDelete: () => void;
	onEdit: (change: DiaperChange) => void;
}) {
	const change = useDiaperChange(changeId);
	const productName = useCell(
		TABLE_IDS.DIAPER_PRODUCTS,
		change?.diaperProductId ?? '',
		'name',
	);
	const [unitSystem] = useUnitSystem();
	const [timeFormat] = useTimeFormat();
	if (!change) return null;

	const inDiaper = change.containsUrine || change.containsStool;
	const inPotty = change.pottyUrine || change.pottyStool;
	const mixed = inDiaper && inPotty;
	const diaperContents = (
		<Contents stool={change.containsStool} urine={change.containsUrine} />
	);
	const details: ReactNode[] = [];
	if (change.diaperProductId && (inDiaper || !inPotty)) {
		details.push(
			typeof productName === 'string' && productName ? (
				<span key="product">{productName}</span>
			) : (
				<fbt desc="Label for missing product" key="product">
					Unknown Product
				</fbt>
			),
		);
	}
	if (change.leakage) {
		details.push(
			<span className="font-semibold text-destructive" key="leaked">
				<fbt desc="Short information text that a diaper has leaked">leaked</fbt>
			</span>,
		);
	}
	if (change.temperature) {
		details.push(
			<span
				className={
					isAbnormalTemperature(change.temperature)
						? 'font-semibold text-destructive'
						: undefined
				}
				key="temperature"
			>
				{unitSystem === 'imperial'
					? `${celsiusToFahrenheit(change.temperature).toFixed(1)} °F`
					: `${change.temperature} °C`}
			</span>,
		);
	}

	return (
		<HistoryRow
			{...getTile(change)}
			details={
				(mixed || details.length > 0) && (
					<>
						{mixed && (
							<span className="block font-medium text-foreground">
								<PottyContents change={change} />
							</span>
						)}
						{details.map((detail, index) => (
							<span key={index}>
								{index > 0 && ', '}
								{detail}
							</span>
						))}
					</>
				)
			}
			location={{
				latitude: change.locationLatitude,
				longitude: change.locationLongitude,
			}}
			notes={change.notes && <Markdown>{change.notes}</Markdown>}
			onDelete={onDelete}
			onEdit={() => onEdit(change)}
			testId="diaper-history-entry"
			time={formatEntryTime(
				change.timestamp,
				timeFormat === '24h' ? 'HH:mm' : 'p',
			)}
			title={
				mixed ? (
					<fbt desc="Diaper contents when an entry also has potty contents">
						Diaper: <fbt:param name="contents">{diaperContents}</fbt:param>
					</fbt>
				) : inDiaper ? (
					diaperContents
				) : inPotty ? (
					<>
						<span className="sr-only">
							<PottyContents change={change} />
						</span>
						<span aria-hidden="true">
							<Contents stool={change.pottyStool} urine={change.pottyUrine} />
						</span>
					</>
				) : (
					<fbt desc="Dry diaper">Dry</fbt>
				)
			}
		/>
	);
}

export default function CareDiaperHistory() {
	const [editing, setEditing] = useState<DiaperChange>();
	const [deleting, setDeleting] = useState<string>();
	const removeDiaperChange = useRemoveDiaperChange();
	const { dateKeys, indexId } = useDiaperChangesByDate();
	const { historyFilterIndicatorProps, indexedHistoryListProps } =
		useHistoryRange({ baseUrl: '/diaper', dateKeys });

	return (
		<div className={styles.history}>
			<HistoryFilterIndicator {...historyFilterIndicatorProps} />
			<IndexedHistoryList {...indexedHistoryListProps} indexId={indexId}>
				{(changeId) => (
					<Entry
						changeId={changeId}
						key={changeId}
						onDelete={() => setDeleting(changeId)}
						onEdit={setEditing}
					/>
				)}
			</IndexedHistoryList>
			{editing && (
				<EditDiaper
					change={editing}
					key={editing.id}
					onClose={() => setEditing(undefined)}
				/>
			)}
			{deleting && (
				<DeleteEntryDialog
					entry={deleting}
					onClose={() => setDeleting(undefined)}
					onDelete={removeDiaperChange}
				/>
			)}
		</div>
	);
}

function EditDiaper({
	change,
	onClose,
}: {
	change: DiaperChange;
	onClose: () => void;
}) {
	const owner = change.profileId;
	const [profileId, setProfileId] = useState(owner ?? '');
	const upsert = useUpsertDiaperChangeForProfile();
	return (
		<CareDiaperForm
			change={change}
			draft={{
				feature: 'trackDiapers',
				id: profileId,
				onChange: owner ? setProfileId : undefined,
				originalId: owner,
			}}
			onClose={onClose}
			onSave={(updated) => (owner ? upsert(updated, profileId, owner) : false)}
		/>
	);
}
