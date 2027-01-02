import type { Cell, Row, Table } from 'tinybase';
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
import { getFeedingTimerRowId } from '@/types/active-session';
import { getDeviceId } from '@/utils/device-id';
import { useSelectedProfileId } from './use-selected-profile-id';

type TrackingCell = 'trackDiapers' | 'trackFeeding';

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

	function inProfile(row: Row | undefined, profileId?: string | null) {
		return (
			!isProfileScoped ||
			profileId === undefined ||
			row?.profileId === profileId
		);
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

	// Unlike the default browse-scoped write, a draft supplies a fixed owner.
	// Recheck the live rows after any asynchronous form work, without falling
	// back to the currently browsed child or recreating a removed edit target.
	function useUpsertForProfile(trackingCell?: TrackingCell) {
		const store = useStore();
		return (
			entity: T,
			profileId: string | undefined,
			previousOwner?: string,
		) => {
			if (
				!store ||
				!isProfileScoped ||
				!profileId ||
				!store.hasRow(TABLE_IDS.PROFILES, profileId)
			)
				return false;

			if (previousOwner !== undefined) {
				if (store.getCell(tableId, entity.id, 'profileId') !== previousOwner)
					return false;
			} else if (store.hasRow(tableId, entity.id)) {
				return false;
			}

			if (previousOwner !== profileId) {
				if (
					trackingCell &&
					store.getCell(TABLE_IDS.PROFILES, profileId, trackingCell) === false
				)
					return false;
				if (
					tableId === TABLE_IDS.FEEDING_SESSIONS &&
					previousOwner !== undefined
				) {
					const runningSessionId = store.getCell(
						TABLE_IDS.ACTIVE_SESSIONS,
						getFeedingTimerRowId(previousOwner),
						'sessionId',
					);
					if (runningSessionId === entity.id) return false;
				}
			}

			const cells = sanitize(entity);
			if (!cells) return false;

			store.setRow(tableId, entity.id, {
				...cells,
				deviceId: getDeviceId(),
				profileId,
			} as Row);
			return true;
		};
	}

	function useRemove() {
		return useDelRowCallback<string>(tableId, (id) => id);
	}

	function useOne(entityId: string | undefined, allProfiles = false) {
		const store = useStore()!;
		const row = useRow(tableId, entityId ?? '', store);
		const [selectedProfileId] = useSelectedProfileId();

		return useMemo(() => {
			if (!entityId || Object.keys(row).length === 0) {
				return undefined;
			}

			if (!allProfiles && !inProfile(row, selectedProfileId)) {
				return undefined;
			}

			return toEntity(entityId, row) ?? undefined;
		}, [allProfiles, entityId, row, selectedProfileId]);
	}

	function findLatest(
		table: Table,
		profileId: string | null | undefined,
		timeField: keyof T & string,
		filterField?: keyof T & string,
		filterValue?: string,
	) {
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
		ids.sort((a, b) => (time(a) === time(b) ? 0 : time(a) > time(b) ? -1 : 1));
		for (const id of ids.slice(1)) {
			const candidate = toEntity(id, table[id]);
			if (candidate) return candidate;
		}
		return undefined;
	}

	function useLatest(
		timeField: keyof T & string,
		filterField?: keyof T & string,
		filterValue?: string,
		targetProfileId?: string | null,
	) {
		const table = useTable(tableId);
		const [selectedProfileId] = useSelectedProfileId();
		const profileId =
			targetProfileId === undefined ? selectedProfileId : targetProfileId;

		return useMemo(
			() => findLatest(table, profileId, timeField, filterField, filterValue),
			[table, profileId, timeField, filterField, filterValue],
		);
	}

	function useGetLatestForProfile(timeField: keyof T & string) {
		const store = useStore();
		return (
			profileId: string,
			filterField?: keyof T & string,
			filterValue?: string,
		) =>
			store
				? findLatest(
						store.getTable(tableId),
						profileId,
						timeField,
						filterField,
						filterValue,
					)
				: undefined;
	}

	function useSnapshot(targetProfileId?: string | null) {
		const store = useStore()!;
		const table = useTable(tableId, store);
		const [selectedProfileId] = useSelectedProfileId();
		const profileId =
			targetProfileId === undefined ? selectedProfileId : targetProfileId;

		return useMemo(
			() =>
				Object.entries(table)
					.filter(([, row]) => inProfile(row, profileId))
					.map(([id, row]) => toEntity(id, row))
					.filter((entity): entity is T => entity !== null),
			[table, profileId],
		);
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
		useGetLatestForProfile,
		useIds,
		useLatest,
		useOne,
		useRemove,
		useSnapshot,
		useUpsert,
		useUpsertForProfile,
	};
}
