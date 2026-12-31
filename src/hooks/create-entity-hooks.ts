import type { Cell, Row } from 'tinybase';
import type { ZodType } from 'zod';
import { useMemo } from 'react';
import {
	useDelRowCallback,
	useRow,
	useRowIds,
	useSetRowCallback,
	useStore,
	useTable,
} from 'tinybase/ui-react';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import { getDeviceId } from '@/utils/device-id';
import { useSelectedProfileId } from './use-selected-profile-id';

interface EntityHooksConfig<T extends { id: string }> {
	// Household entities are shared by all children and have no profile id.
	household?: boolean;
	sanitize: (entity: T) => Record<string, unknown> | null;
	tableId: string;
	toEntity: (id: string, row: Row) => T | null;
}

export function createRowParser<T>(
	schema: ZodType<T>,
	label: string,
): (id: string, row: Row) => T | null {
	return (id: string, row: Row): T | null => {
		const result = schema.safeParse({
			...row,
			id,
		});

		if (!result.success) {
			// eslint-disable-next-line no-console
			console.warn(`Invalid ${label} data for id ${id}:`, result.error.issues);
			return null;
		}

		return result.data;
	};
}

export function createEntityHooks<T extends { id: string }>(
	config: EntityHooksConfig<T>,
) {
	const { household = false, sanitize, tableId, toEntity } = config;
	const isProfileScoped = !household && tableId !== TABLE_IDS.PROFILES;

	function inProfile(row: Row | undefined, profileId?: string) {
		return !isProfileScoped || !profileId || row?.profileId === profileId;
	}

	function useUpsert() {
		const [selectedProfileId] = useSelectedProfileId();
		return useSetRowCallback<T>(
			tableId,
			(entity) => entity.id,
			(entity) => {
				const cells = sanitize(entity);
				if (!cells) return {} as Row;

				const result: Record<string, Cell> = {
					...(cells as Record<string, Cell>),
					deviceId: getDeviceId() as Cell,
				};

				if (isProfileScoped && selectedProfileId) {
					result.profileId = selectedProfileId as Cell;
				}

				return result as Row;
			},
			[selectedProfileId],
		);
	}

	function useRemove() {
		return useDelRowCallback<string>(tableId, (id) => id);
	}

	function useOne(entityId: string | undefined) {
		const store = useStore()!;
		const row = useRow(tableId, entityId ?? '', store);
		const [selectedProfileId] = useSelectedProfileId();

		return useMemo(() => {
			if (!entityId || Object.keys(row).length === 0) {
				return undefined;
			}

			if (!inProfile(row, selectedProfileId)) {
				return undefined;
			}

			return toEntity(entityId, row) ?? undefined;
		}, [entityId, row, selectedProfileId]);
	}

	function useLatest(
		timeField: keyof T & string,
		filterField?: keyof T & string,
		filterValue?: string,
	) {
		const table = useTable(tableId);
		const [profileId] = useSelectedProfileId();

		return useMemo(() => {
			const ids = Object.keys(table).filter((id) => {
				const row = table[id];
				return (
					inProfile(row, profileId) &&
					(!filterField || row[filterField] === filterValue)
				);
			});
			if (!ids.length) return undefined;

			const time = (id: string) => {
				const value = table[id][timeField];
				return typeof value === 'string' ? value : '';
			};
			const newest = ids.reduce((a, b) => (time(b) > time(a) ? b : a));
			const entity = toEntity(newest, table[newest]);
			if (entity) return entity;

			// Only sort the history if the newest row is malformed.
			ids.sort((a, b) =>
				time(a) === time(b) ? 0 : time(a) > time(b) ? -1 : 1,
			);
			for (const id of ids.slice(1)) {
				const candidate = toEntity(id, table[id]);
				if (candidate) return candidate;
			}
			return undefined;
		}, [table, profileId, timeField, filterField, filterValue]);
	}

	function useSnapshotOf(profileId: string | undefined) {
		const store = useStore()!;
		const table = useTable(tableId, store);

		return useMemo(
			() =>
				Object.entries(table)
					.filter(([, row]) => inProfile(row, profileId))
					.map(([id, row]) => toEntity(id, row))
					.filter((entity): entity is T => entity !== null),
			[table, profileId],
		);
	}

	function useSnapshot() {
		const [selectedProfileId] = useSelectedProfileId();
		return useSnapshotOf(selectedProfileId);
	}

	/** The entities of all children, including those without a known child. */
	function useHouseholdSnapshot() {
		return useSnapshotOf(undefined);
	}

	function useIds() {
		const store = useStore()!;
		const [selectedProfileId] = useSelectedProfileId();
		const allIds = useRowIds(tableId, store);
		const table = useTable(tableId, store);

		return useMemo(() => {
			return allIds.filter((id) => inProfile(table[id], selectedProfileId));
		}, [allIds, selectedProfileId, table]);
	}

	return {
		useHouseholdSnapshot,
		useIds,
		useLatest,
		useOne,
		useRemove,
		useSnapshot,
		useUpsert,
	};
}
