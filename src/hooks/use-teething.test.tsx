import { act, renderHook } from '@testing-library/react';
import { createMergeableStore } from 'tinybase';
import { describe, expect, it, vi } from 'vitest';
import { TABLE_IDS } from '@/lib/tinybase-sync/constants';
import {
	createTestStore,
	TinyBaseTestWrapper,
} from '@/test-utils/tinybase-test-wrapper';
import { getToothRowId } from '@/types/teething';
import { useSelectedProfileId } from './use-selected-profile-id';
import {
	useTeethSnapshot,
	useTooth,
	useUpsertTooth,
	useUpsertToothForProfile,
} from './use-teething';

vi.mock('@/utils/device-id', () => ({
	getDeviceId: () => 'test-device-id',
}));

describe('useTeething', () => {
	describe('useUpsertTooth', () => {
		it('preserves both children’s records for the same tooth number', () => {
			const store = createTestStore()
				.setRow(TABLE_IDS.PROFILES, 'child-a', { name: 'Robin' })
				.setRow(TABLE_IDS.PROFILES, 'child-b', { name: 'Sasha' });
			const { result } = renderHook(
				() => ({
					select: useSelectedProfileId()[1],
					teeth: useTeethSnapshot(),
					upsert: useUpsertTooth(),
				}),
				{
					wrapper: ({ children }) => (
						<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
					),
				},
			);
			const first = { date: '2024-01-01', id: '71', toothId: 71 };
			const second = { date: '2024-02-01', id: '71', toothId: 71 };

			act(() => result.current.select('child-a'));
			act(() => result.current.upsert(first));
			act(() => result.current.select('child-b'));
			act(() => result.current.upsert(second));
			expect(result.current.teeth).toMatchObject([
				{ date: second.date, profileId: 'child-b', toothId: 71 },
			]);

			act(() => result.current.select('child-a'));
			expect(result.current.teeth).toMatchObject([
				{ date: first.date, profileId: 'child-a', toothId: 71 },
			]);
		});

		it('converges on one row when both devices log the same tooth offline', () => {
			const before = createMergeableStore('before').setRow(
				TABLE_IDS.PROFILES,
				'child',
				{ name: 'Robin' },
			);
			const after = createMergeableStore('after').merge(before);
			const device = (store: typeof before) =>
				renderHook(useUpsertTooth, {
					wrapper: ({ children }) => (
						<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
					),
				});
			const first = device(before);
			const second = device(after);
			act(() => first.result.current({ date: '2024-01-01', toothId: 51 }));
			act(() => second.result.current({ date: '2024-02-01', toothId: 51 }));
			act(() => {
				after.merge(before);
			});

			expect(before.getTable(TABLE_IDS.TEETHING)).toEqual(
				after.getTable(TABLE_IDS.TEETHING),
			);
			expect(before.getRowIds(TABLE_IDS.TEETHING)).toEqual(['tooth:child:51']);
		});
	});

	describe('useUpsertToothForProfile', () => {
		it('refuses to write when the destination is missing or the source owner changed', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.PROFILES, 'mika', { name: 'Mika' });
			const id = getToothRowId('mika', 51);
			store.setRow(TABLE_IDS.TEETHING, id, {
				date: '2024-01-01',
				profileId: 'mika',
				toothId: 51,
			});
			const { result } = renderHook(useUpsertToothForProfile, {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});
			const tooth = { date: '2025-01-01', toothId: 51 };
			expect(result.current(tooth, 'mika', 'ada')).toBe(false);
			expect(result.current(tooth, 'ada', 'mika')).toBe(false);
			expect(store.getRow(TABLE_IDS.TEETHING, id)).toMatchObject({
				date: '2024-01-01',
				profileId: 'mika',
			});
		});

		it('reuses a cleared tooth row, but will not overwrite a live eruption', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.PROFILES, 'mika', { name: 'Mika' });
			const id = getToothRowId('mika', 51);
			store.setRow(TABLE_IDS.TEETHING, id, {
				profileId: 'mika',
				toothId: '51',
			});
			const { result } = renderHook(useUpsertToothForProfile, {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});
			const tooth = { date: '2025-01-01', toothId: 51 };
			expect(result.current(tooth, 'mika')).toBe(true);
			expect(result.current({ ...tooth, date: '2025-02-01' }, 'mika')).toBe(
				'already-recorded',
			);
			expect(store.getRowIds(TABLE_IDS.TEETHING)).toEqual([id]);
			expect(store.getRow(TABLE_IDS.TEETHING, id)).toMatchObject({
				date: '2025-01-01',
				profileId: 'mika',
				toothId: 51,
			});
		});
	});

	describe('useTooth', () => {
		it('should return the tooth record for valid id', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.TEETHING, 't51', {
				date: '2024-01-01',
				toothId: 51,
			});

			const { result } = renderHook(() => useTooth('t51'), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current).toEqual({
				date: '2024-01-01',
				id: 't51',
				toothId: 51,
			});
		});
	});

	describe('useTeethSnapshot', () => {
		it('should return all teeth records', () => {
			const store = createTestStore();
			store.setRow(TABLE_IDS.TEETHING, 't51', { toothId: 51 });

			const { result } = renderHook(() => useTeethSnapshot(), {
				wrapper: ({ children }) => (
					<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
				),
			});

			expect(result.current).toHaveLength(1);
			expect(result.current[0]).toEqual({
				id: 't51',
				toothId: 51,
			});
		});
	});

	it('should return undefined and log warning when data is invalid', () => {
		const store = createTestStore();
		// Missing required toothId
		store.setRow(TABLE_IDS.TEETHING, 'invalid-id', {
			date: '2024-01-01',
		});

		const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

		const { result } = renderHook(() => useTooth('invalid-id'), {
			wrapper: ({ children }) => (
				<TinyBaseTestWrapper store={store}>{children}</TinyBaseTestWrapper>
			),
		});

		expect(result.current).toBeUndefined();
		expect(consoleSpy).toHaveBeenCalledWith(
			expect.stringContaining('Invalid tooth data for id invalid-id:'),
			expect.any(Array),
		);

		consoleSpy.mockRestore();
	});
});
