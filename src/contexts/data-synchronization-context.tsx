'use client';

import {
	createContext,
	useCallback,
	useEffect,
	useMemo,
	useReducer,
} from 'react';
import { getItem, removeItem, setItem, STORAGE_KEYS } from '@/lib/storage';

export type JoinStrategy = 'merge' | 'overwrite' | 'clear';

function isJoinStrategy(candidate: string | null): candidate is JoinStrategy {
	return (
		candidate === 'clear' || candidate === 'merge' || candidate === 'overwrite'
	);
}

type RoomState =
	| { status: 'restoring' }
	| { status: 'local' }
	| { room: string; status: 'joined'; strategy: JoinStrategy };

type RoomEvent =
	| { room: string | null; strategy: JoinStrategy; type: 'restore' }
	| { room: string; strategy: JoinStrategy; type: 'join' }
	| { type: 'leave' }
	| { room: string; type: 'applied' };

function transitionRoom(state: RoomState, event: RoomEvent): RoomState {
	switch (event.type) {
		case 'restore':
		case 'join':
			if (event.type === 'restore' && state.status !== 'restoring')
				return state;
			return event.room
				? { room: event.room, status: 'joined', strategy: event.strategy }
				: { status: 'local' };
		case 'leave':
			return { status: 'local' };
		case 'applied':
			return state.status === 'joined' && state.room === event.room
				? { ...state, strategy: 'overwrite' }
				: state;
	}
}

interface DataSynchronizationContextProps {
	isHydrated: boolean;
	joinRoom: (roomId: string, strategy: JoinStrategy) => void;
	joinStrategy: JoinStrategy;
	leaveRoom: () => void;
	resetJoinStrategy: () => void;
	room: string | undefined;
}

export const DataSynchronizationContext =
	createContext<DataSynchronizationContextProps>({
		isHydrated: false,
		joinRoom: () => {},
		joinStrategy: 'merge',
		leaveRoom: () => {},
		resetJoinStrategy: () => {},
		room: undefined,
	});

interface DataSynchronizationProviderProps {
	children: React.ReactNode;
}

export function DataSynchronizationProvider({
	children,
}: DataSynchronizationProviderProps) {
	const [state, dispatch] = useReducer(transitionRoom, { status: 'restoring' });
	const isHydrated = state.status !== 'restoring';
	const room = state.status === 'joined' ? state.room : undefined;
	const joinStrategy = state.status === 'joined' ? state.strategy : 'merge';

	const joinRoom = useCallback((room: string, strategy: JoinStrategy) => {
		dispatch({ room, strategy, type: 'join' });
	}, []);
	const leaveRoom = useCallback(() => dispatch({ type: 'leave' }), []);
	const resetJoinStrategy = useCallback(() => {
		if (room) dispatch({ room, type: 'applied' });
	}, [room]);

	useEffect(() => {
		const strategy = getItem(STORAGE_KEYS.ROOM_JOIN_STRATEGY);
		dispatch({
			room: getItem(STORAGE_KEYS.ROOM),
			strategy: isJoinStrategy(strategy) ? strategy : 'merge',
			type: 'restore',
		});
	}, []);

	useEffect(() => {
		if (!isHydrated) {
			return;
		}

		if (!room) {
			removeItem(STORAGE_KEYS.ROOM);
			removeItem(STORAGE_KEYS.ROOM_JOIN_STRATEGY);
			return;
		}
		setItem(STORAGE_KEYS.ROOM, room);
		setItem(STORAGE_KEYS.ROOM_JOIN_STRATEGY, joinStrategy);
	}, [isHydrated, joinStrategy, room]);

	const contextValue = useMemo(
		() => ({
			isHydrated,
			joinRoom,
			joinStrategy,
			leaveRoom,
			resetJoinStrategy,
			room,
		}),
		[isHydrated, joinRoom, joinStrategy, leaveRoom, resetJoinStrategy, room],
	);

	return (
		<DataSynchronizationContext.Provider value={contextValue}>
			{children}
		</DataSynchronizationContext.Provider>
	);
}
