import type PartySocket from 'partysocket';
import type { MergeableContent, MergeableStore } from 'tinybase';
import type { Synchronizer } from 'tinybase/synchronizers';
import { createMergeableStore } from 'tinybase';
import { createCustomSynchronizer } from 'tinybase/synchronizers';
import {
	decrypt,
	encrypt,
	jsonParseWithUndefined,
	jsonStringWithUndefined,
} from './crypto';

type IdOrNull = string | null;
type Message = number;
type Receive = (
	fromClientId: string,
	requestId: IdOrNull,
	message: Message,
	body: unknown,
) => void;
type Send = (
	toClientId: IdOrNull,
	requestId: IdOrNull,
	message: Message,
	body: unknown,
) => void;

const MAX_SNAPSHOT_SAVE_ATTEMPTS = 6;
const MESSAGE_SEPARATOR = '\n';
const REQUEST_TIMEOUT_SECONDS = 1;
const SNAPSHOT_REQUEST_TIMEOUT_MS = 15_000;
const SNAPSHOT_RETRY_BASE_DELAY_MS = 100;

/**
 * A snapshot request that reached the server but was rejected. `status` lets
 * callers tell rate limits and outages apart from other failures.
 */
export class SnapshotRequestError extends Error {
	readonly status: number;

	constructor(message: string, status: number) {
		super(message);
		this.name = 'SnapshotRequestError';
		this.status = status;
	}
}

interface SnapshotRevision {
	hashes?: string;
	storeUrl: string;
	version: string;
}

// A revision only authorizes writes from the store that actually merged it.
// Serialize reads and writes on that store, including conflict retries.
const revisions = new WeakMap<MergeableStore, SnapshotRevision>();
const operations = new WeakMap<MergeableStore, Promise<void>>();

function runSnapshotOperation<Result>(
	store: MergeableStore,
	operation: () => Promise<Result>,
): Promise<Result> {
	const previous = operations.get(store) ?? Promise.resolve();
	const result = previous.then(operation);
	operations.set(
		store,
		result.then(
			() => undefined,
			() => undefined,
		),
	);
	return result;
}

function requestSignal(signal?: AbortSignal) {
	signal?.throwIfAborted();
	const timeout = AbortSignal.timeout(SNAPSHOT_REQUEST_TIMEOUT_MS);
	return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function waitForSnapshotRetry(attempt: number): Promise<void> {
	const exponentialDelay = SNAPSHOT_RETRY_BASE_DELAY_MS * 2 ** attempt;
	const jitter = Math.random() * SNAPSHOT_RETRY_BASE_DELAY_MS;
	return new Promise((resolve) => {
		setTimeout(resolve, exponentialDelay + jitter);
	});
}

function rememberRevision(
	store: MergeableStore,
	storeUrl: string,
	response: Response,
	content?: MergeableContent,
) {
	// Cloudflare can weaken ETags when compressing responses.
	const version = response.headers?.get('ETag')?.replace(/^W\//, '');
	if (!version) {
		revisions.delete(store);
		return;
	}
	revisions.set(store, {
		hashes: content && [content[0][2], content[1][2]].join(':'),
		storeUrl,
		version,
	});
}

function getStoreProtocol(host: string): 'http' | 'https' {
	return host.startsWith('localhost') || host.startsWith('127.0.0.1')
		? 'http'
		: 'https';
}

/**
 * Creates an encrypted PartyKit synchronizer for a MergeableStore.
 *
 * Messages are encrypted end-to-end: the server only sees opaque ciphertext
 * and relays messages between clients without being able to read them.
 *
 * Callers manage encrypted snapshots separately from live peer updates.
 */
export async function createEncryptedPartyKitSynchronizer(
	store: MergeableStore,
	connection: PartySocket,
	encryptionKey: CryptoKey,
	onIgnoredError?: (error: unknown) => void,
	signal?: AbortSignal,
): Promise<Synchronizer> {
	const send: Send = (toClientId, requestId, message, body) => {
		const payload = jsonStringWithUndefined([requestId, message, body]);
		void encrypt(payload, encryptionKey)
			.then((encrypted) => {
				if (signal?.aborted) return;
				const wire = (toClientId ?? '') + MESSAGE_SEPARATOR + encrypted;
				connection.send(wire);
			})
			.catch((error) => onIgnoredError?.(error));
	};

	const registerReceive = (receive: Receive) => {
		const listener = async (event: MessageEvent) => {
			try {
				const data =
					typeof event.data === 'string'
						? event.data
						: event.data.toString('utf8');
				const splitAt = data.indexOf(MESSAGE_SEPARATOR);
				if (splitAt === -1) return;

				const fromClientId = data.slice(0, splitAt);
				const encrypted = data.slice(splitAt + 1);
				const decrypted = await decrypt(encrypted, encryptionKey);
				if (signal?.aborted) return;
				const [requestId, message, body] =
					jsonParseWithUndefined<[IdOrNull, Message, unknown]>(decrypted);
				receive(fromClientId, requestId, message, body);
			} catch (error) {
				onIgnoredError?.(error);
			}
		};
		connection.addEventListener(
			'message',
			listener as unknown as EventListener,
		);
		return listener;
	};

	const destroy = () => {
		connection.close();
	};

	const synchronizer = createCustomSynchronizer(
		store,
		send,
		registerReceive,
		destroy,
		REQUEST_TIMEOUT_SECONDS,
		undefined,
		undefined,
		onIgnoredError,
	) as Synchronizer;

	// Wait for the WebSocket to open, while also polling readyState to avoid
	// missing an `open` event that fires between the initial check and listener
	// registration (a race seen on very fast local and mobile connections).
	return new Promise<Synchronizer>((resolve) => {
		const timers: {
			fallback?: ReturnType<typeof setTimeout>;
			poll?: ReturnType<typeof setInterval>;
		} = {};
		const finish = () => {
			if (timers.poll) clearInterval(timers.poll);
			if (timers.fallback) clearTimeout(timers.fallback);
			signal?.removeEventListener('abort', finish);
			connection.removeEventListener('open', finish);
			connection.removeEventListener('error', finish);
			resolve(synchronizer);
		};

		if (connection.readyState === 1) {
			resolve(synchronizer);
			return;
		}

		signal?.addEventListener('abort', finish, { once: true });
		connection.addEventListener('open', finish);
		connection.addEventListener('error', finish);
		timers.poll = setInterval(() => {
			if (connection.readyState === 1) finish();
		}, 25);
		timers.fallback = setTimeout(finish, 5000);
	});
}

interface LoadOptions {
	/** Replace local data only after the entire response has been read and decrypted. */
	replace?: boolean;
	signal?: AbortSignal;
}

interface SaveOptions {
	/** Run the same migrations as on initial load when a conflict requires another merge. */
	prepareMergedSnapshot?: () => Promise<void>;
	signal?: AbortSignal;
}

async function performSnapshotLoad(
	store: MergeableStore,
	storeUrl: string,
	encryptionKey: CryptoKey,
	{ replace, signal }: LoadOptions,
): Promise<boolean> {
	const response = await fetch(storeUrl, {
		cache: 'no-store',
		mode: 'cors',
		signal: requestSignal(signal),
	});
	if (!response.ok) {
		const errorBody = await response.text();
		throw new SnapshotRequestError(
			`Snapshot GET failed (${response.status}): ${errorBody || response.statusText}`,
			response.status,
		);
	}
	const encrypted = await response.text();
	const hasSnapshot = encrypted !== '' && encrypted !== 'null';
	const content = hasSnapshot
		? jsonParseWithUndefined<MergeableContent>(
				await decrypt(encrypted, encryptionKey),
			)
		: undefined;
	// Aborting fetch cannot cancel decryption already in progress.
	signal?.throwIfAborted();
	if (
		hasSnapshot &&
		(!Array.isArray(content?.[0]) || !Array.isArray(content?.[1]))
	) {
		throw new Error('Invalid snapshot content');
	}
	if (replace) {
		store.setMergeableContent(
			content ?? createMergeableStore().getMergeableContent(),
		);
	} else if (content) {
		store.applyMergeableChanges(content);
	}
	rememberRevision(store, storeUrl, response, content);
	return !!content;
}

export function loadServerSnapshot(
	store: MergeableStore,
	storeUrl: string,
	encryptionKey: CryptoKey,
	options: LoadOptions = {},
): Promise<boolean> {
	return runSnapshotOperation(store, () =>
		performSnapshotLoad(store, storeUrl, encryptionKey, options),
	);
}

export function saveServerSnapshot(
	store: MergeableStore,
	storeUrl: string,
	encryptionKey: CryptoKey,
	{ prepareMergedSnapshot, signal }: SaveOptions = {},
): Promise<void> {
	return runSnapshotOperation(store, async () => {
		for (let attempt = 0; attempt < MAX_SNAPSHOT_SAVE_ATTEMPTS; attempt++) {
			signal?.throwIfAborted();
			let revision = revisions.get(store);
			if (revision?.storeUrl !== storeUrl) {
				const loaded = await performSnapshotLoad(
					store,
					storeUrl,
					encryptionKey,
					{ signal },
				);
				if (loaded && prepareMergedSnapshot) {
					try {
						await prepareMergedSnapshot();
					} catch (error) {
						revisions.delete(store);
						throw error;
					}
				}
				signal?.throwIfAborted();
				revision = revisions.get(store);
				if (!revision) throw new Error('Missing snapshot ETag');
			}
			if (revision.hashes === store.getMergeableContentHashes().join(':'))
				return;
			const content = store.getMergeableContent();
			const response = await fetch(storeUrl, {
				body: await encrypt(jsonStringWithUndefined(content), encryptionKey),
				cache: 'no-store',
				headers: { 'If-Match': revision.version },
				method: 'PUT',
				mode: 'cors',
				signal: requestSignal(signal),
			});
			if (response.ok) {
				rememberRevision(store, storeUrl, response, content);
				return;
			}
			if (response.status === 412) {
				revisions.delete(store);
				if (attempt < MAX_SNAPSHOT_SAVE_ATTEMPTS - 1) {
					await waitForSnapshotRetry(attempt);
					continue;
				}
			}
			const errorBody = await response.text();
			throw new SnapshotRequestError(
				`Snapshot PUT failed (${response.status}): ${errorBody || response.statusText}`,
				response.status,
			);
		}
	});
}

/**
 * Builds the HTTP URL for the store snapshot endpoint.
 */
export function getStoreUrl(connection: PartySocket): string {
	const { host, room } = connection.partySocketOptions;
	const protocol = getStoreProtocol(host);
	return `${protocol}://${host}/parties/${connection.name}/${room}/store`;
}
