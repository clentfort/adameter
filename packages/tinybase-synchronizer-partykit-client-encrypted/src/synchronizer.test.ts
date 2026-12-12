import { createMergeableStore } from 'tinybase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encrypt, getEncryptionKey, jsonStringWithUndefined } from './crypto';
import {
	createEncryptedPartyKitSynchronizer,
	getStoreUrl,
	loadServerSnapshot,
	saveServerSnapshot,
} from './synchronizer';

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

// Mock createCustomSynchronizer
const mockCreateCustomSynchronizer = vi.fn();
vi.mock('tinybase/synchronizers', () => ({
	createCustomSynchronizer: (...args: unknown[]) =>
		mockCreateCustomSynchronizer(...args),
}));

async function waitForMockCallCount(
	mock: ReturnType<typeof vi.fn>,
	minimumCallCount: number,
) {
	for (let attempt = 0; attempt < 20; attempt++) {
		if (mock.mock.calls.length >= minimumCallCount) {
			return;
		}

		await new Promise((resolve) => {
			setTimeout(resolve, 10);
		});
	}
}

function emptySnapshotResponse(version = '"0"') {
	return {
		headers: { get: () => version },
		ok: true,
		text: () => Promise.resolve('null'),
	};
}

// Minimal mock store
function createMockStore() {
	let mergedChanges: unknown = null;
	const content = [
		[
			{ table1: { row1: [{ cell1: ['hello', 'ts1', 'hash1'] }, '', 'hash2'] } },
			'',
			'hash3',
		],
		[{}, '', 'hash4'],
		'hash5',
	];

	const getMergeableContent = vi.fn(() => content);
	return {
		applyMergeableChanges: vi.fn((changes: unknown) => {
			mergedChanges = changes;
		}),
		getLastMerged: () => mergedChanges,
		getMergeableContent,
		getMergeableContentHashes: () =>
			getMergeableContent()
				.slice(0, 2)
				.map((part) => part[2]),
	};
}

describe('getStoreUrl', () => {
	it('builds https URL for production host', () => {
		const connection = {
			name: 'tinybase',
			partySocketOptions: {
				host: 'my-project.account.partykit.dev',
				room: 'abc123',
			},
		};

		const url = getStoreUrl(connection as never);
		expect(url).toBe(
			'https://my-project.account.partykit.dev/parties/tinybase/abc123/store',
		);
	});

	it('builds http URL for localhost', () => {
		const connection = {
			name: 'tinybase',
			partySocketOptions: {
				host: 'localhost:1999',
				room: 'abc123',
			},
		};

		const url = getStoreUrl(connection as never);
		expect(url).toBe('http://localhost:1999/parties/tinybase/abc123/store');
	});

	it('builds http URL for 127.0.0.1', () => {
		const connection = {
			name: 'tinybase',
			partySocketOptions: {
				host: '127.0.0.1:1999',
				room: 'test-room',
			},
		};

		const url = getStoreUrl(connection as never);
		expect(url).toBe('http://127.0.0.1:1999/parties/tinybase/test-room/store');
	});
});

describe('loadServerSnapshot', () => {
	let encryptionKey: CryptoKey;

	beforeEach(async () => {
		encryptionKey = await getEncryptionKey('test-room');
		mockFetch.mockReset();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('throws when server responds with non-ok status', async () => {
		mockFetch.mockResolvedValue({
			ok: false,
			status: 500,
			statusText: 'Internal Server Error',
			text: () => Promise.resolve('{"error":"boom"}'),
		});
		const store = createMockStore();

		await expect(
			loadServerSnapshot(
				store as never,
				'https://example.com/store',
				encryptionKey,
			),
		).rejects.toThrow('Snapshot GET failed (500): {"error":"boom"}');
		expect(store.applyMergeableChanges).not.toHaveBeenCalled();
	});

	it('returns false when response body is empty', async () => {
		mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve('') });
		const store = createMockStore();

		const result = await loadServerSnapshot(
			store as never,
			'https://example.com/store',
			encryptionKey,
		);

		expect(result).toBe(false);
		expect(store.applyMergeableChanges).not.toHaveBeenCalled();
	});

	it('returns false when response body is "null"', async () => {
		mockFetch.mockResolvedValue({
			ok: true,
			text: () => Promise.resolve('null'),
		});
		const store = createMockStore();

		const result = await loadServerSnapshot(
			store as never,
			'https://example.com/store',
			encryptionKey,
		);

		expect(result).toBe(false);
		expect(store.applyMergeableChanges).not.toHaveBeenCalled();
	});

	it('decrypts and applies mergeable content to the store', async () => {
		const mergeableContent = [
			[
				{ table1: { row1: [{ cell1: ['value', 'ts', 'hash'] }, '', ''] } },
				'',
				'',
			],
			[{}, '', ''],
			'',
		];
		const serialized = jsonStringWithUndefined(mergeableContent);
		const encrypted = await encrypt(serialized, encryptionKey);

		mockFetch.mockResolvedValue({
			ok: true,
			text: () => Promise.resolve(encrypted),
		});

		const store = createMockStore();
		const result = await loadServerSnapshot(
			store as never,
			'https://example.com/store',
			encryptionKey,
		);

		expect(result).toBe(true);
		expect(store.applyMergeableChanges).toHaveBeenCalledOnce();
		expect(store.applyMergeableChanges).toHaveBeenCalledWith(mergeableContent);
	});

	it('blocks saves until an in-flight snapshot load has been applied', async () => {
		const storeUrl = 'https://example.com/loading-store';
		const remoteContent = [[{}, '', ''], [{}, '', ''], ''];
		const encryptedRemote = await encrypt(
			jsonStringWithUndefined(remoteContent),
			encryptionKey,
		);
		let resolveSnapshotText!: (value: string) => void;
		mockFetch
			.mockResolvedValueOnce({
				headers: { get: () => '"5"' },
				ok: true,
				text: () =>
					new Promise<string>((resolve) => {
						resolveSnapshotText = resolve;
					}),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"6"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		const load = loadServerSnapshot(store as never, storeUrl, encryptionKey);
		await waitForMockCallCount(mockFetch, 1);
		const save = saveServerSnapshot(store as never, storeUrl, encryptionKey);
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(mockFetch).toHaveBeenCalledOnce();
		resolveSnapshotText(encryptedRemote);
		await Promise.all([load, save]);

		expect(store.applyMergeableChanges).toHaveBeenCalledWith(remoteContent);
		expect(mockFetch.mock.calls[1][1].headers).toEqual({
			'If-Match': '"5"',
		});
	});

	it('preserves local data when a clear join receives a malformed snapshot', async () => {
		const local = createMergeableStore().setValue('local', true);
		mockFetch.mockResolvedValueOnce({
			...emptySnapshotResponse(),
			text: () => encrypt('null', encryptionKey),
		});
		await expect(
			loadServerSnapshot(local, 'https://example.com/invalid', encryptionKey, {
				replace: true,
			}),
		).rejects.toThrow('Invalid snapshot content');
		expect(local.getValues()).toEqual({ local: true });
	});

	it('replaces local content only on the initial clear join', async () => {
		const url = 'https://example.com/replace';
		const local = createMergeableStore().setValue('old', true);
		const remote = createMergeableStore().setValue('remote', true);
		const encrypted = await encrypt(
			jsonStringWithUndefined(remote.getMergeableContent()),
			encryptionKey,
		);
		mockFetch.mockResolvedValue({
			...emptySnapshotResponse(),
			text: async () => encrypted,
		});
		await loadServerSnapshot(local, url, encryptionKey, { replace: true });
		local.setValue('offline', true);
		await loadServerSnapshot(local, url, encryptionKey);
		expect(local.getValues()).toEqual({ offline: true, remote: true });
	});

	it('passes correct fetch options', async () => {
		mockFetch.mockResolvedValue({ ok: true, text: () => Promise.resolve('') });
		const store = createMockStore();

		await loadServerSnapshot(
			store as never,
			'https://example.com/store',
			encryptionKey,
		);

		expect(mockFetch).toHaveBeenCalledWith('https://example.com/store', {
			cache: 'no-store',
			mode: 'cors',
			signal: expect.any(AbortSignal),
		});
	});
});

describe('saveServerSnapshot', () => {
	let encryptionKey: CryptoKey;

	beforeEach(async () => {
		encryptionKey = await getEncryptionKey('test-room');
		mockFetch.mockReset();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('encrypts store content and PUTs it to the server', async () => {
		mockFetch
			.mockResolvedValueOnce(emptySnapshotResponse())
			.mockResolvedValueOnce({ ok: true });
		const store = createMockStore();

		await saveServerSnapshot(
			store as never,
			'https://example.com/store',
			encryptionKey,
		);

		expect(mockFetch).toHaveBeenCalledTimes(2);

		const [url, options] = mockFetch.mock.calls[1];
		expect(url).toBe('https://example.com/store');
		expect(options.method).toBe('PUT');
		expect(options.cache).toBe('no-store');
		expect(options.mode).toBe('cors');
		expect(typeof options.body).toBe('string');
		expect(options.body.length).toBeGreaterThan(0);
		expect(options.headers).toEqual({ 'If-Match': '"0"' });
	});

	it('loads the server snapshot before the first upload', async () => {
		const storeUrl = 'https://example.com/unseen-store';
		const remoteContent = [[{}, '', 'remote1'], [{}, '', 'remote2'], ''];
		mockFetch
			.mockResolvedValueOnce({
				headers: { get: () => '"5"' },
				ok: true,
				text: async () =>
					encrypt(jsonStringWithUndefined(remoteContent), encryptionKey),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"6"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch.mock.calls[0][1].method).toBeUndefined();
		expect(store.applyMergeableChanges).toHaveBeenCalledWith(remoteContent);
		expect(mockFetch.mock.calls[1][1].headers).toEqual({ 'If-Match': '"5"' });
	});

	it('skips the upload when the server already has the same content', async () => {
		const storeUrl = 'https://example.com/in-sync-store';
		const store = createMockStore();
		const sameContent = store.getMergeableContent();
		mockFetch.mockResolvedValueOnce({
			headers: { get: () => '"5"' },
			ok: true,
			text: async () =>
				encrypt(jsonStringWithUndefined(sameContent), encryptionKey),
		});

		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch).toHaveBeenCalledOnce();
	});

	it('reports the HTTP status of rejected requests', async () => {
		mockFetch.mockResolvedValueOnce({
			ok: false,
			status: 429,
			statusText: 'Too Many Requests',
			text: () => Promise.resolve(''),
		});
		const store = createMockStore();

		await expect(
			saveServerSnapshot(
				store as never,
				'https://example.com/limited-store',
				encryptionKey,
			),
		).rejects.toMatchObject({ name: 'SnapshotRequestError', status: 429 });
	});

	it('does not reuse another store’s revision for the same room', async () => {
		const url = 'https://example.com/shared-room';
		const remote = createMergeableStore().setValue('remote', true);
		const encrypted = await encrypt(
			jsonStringWithUndefined(remote.getMergeableContent()),
			encryptionKey,
		);
		const response = {
			...emptySnapshotResponse('"4"'),
			text: async () => encrypted,
		};
		mockFetch
			.mockResolvedValueOnce(response)
			.mockResolvedValueOnce(response)
			.mockResolvedValueOnce(emptySnapshotResponse('"5"'));
		await loadServerSnapshot(createMergeableStore(), url, encryptionKey);
		const local = createMergeableStore().setValue('local', true);
		await saveServerSnapshot(local, url, encryptionKey);
		expect(local.getValues()).toEqual({ local: true, remote: true });
		expect(mockFetch.mock.calls[2][1].headers).toEqual({ 'If-Match': '"4"' });
	});

	it('never sends an unconditional PUT when the relay omits the revision', async () => {
		mockFetch.mockResolvedValue({ ok: true, text: async () => 'null' });
		await expect(
			saveServerSnapshot(
				createMergeableStore(),
				'https://example.com/missing-etag',
				encryptionKey,
			),
		).rejects.toThrow('ETag');
		expect(mockFetch).toHaveBeenCalledOnce();
	});

	it('ignores a conflict response if the device left while reading it', async () => {
		const url = 'https://example.com/left-room';
		const controller = new AbortController();
		const local = createMergeableStore().setValue('local', true);
		const remote = createMergeableStore().setValue('remote', true);
		const encrypted = await encrypt(
			jsonStringWithUndefined(remote.getMergeableContent()),
			encryptionKey,
		);
		mockFetch
			.mockResolvedValueOnce(emptySnapshotResponse())
			.mockResolvedValueOnce({ ok: false, status: 412 })
			.mockResolvedValueOnce({
				...emptySnapshotResponse('"1"'),
				text: async () => {
					controller.abort();
					return encrypted;
				},
			});
		await expect(
			saveServerSnapshot(local, url, encryptionKey, {
				signal: controller.signal,
			}),
		).rejects.toMatchObject({ name: 'AbortError' });
		expect(local.getValues()).toEqual({ local: true });
		expect(mockFetch).toHaveBeenCalledTimes(3);
	});

	it('serializes overlapping saves for the same room', async () => {
		const storeUrl = 'https://example.com/queued-store';
		let resolveFirstSave!: (response: {
			headers: { get: () => string };
			ok: boolean;
			status: number;
		}) => void;
		mockFetch
			.mockResolvedValueOnce(emptySnapshotResponse())
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveFirstSave = resolve;
					}),
			)
			.mockResolvedValueOnce({
				headers: { get: () => '"2"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		const firstSave = saveServerSnapshot(
			store as never,
			storeUrl,
			encryptionKey,
		);
		await waitForMockCallCount(mockFetch, 2);
		store.getMergeableContent.mockReturnValue([[{}, '', ''], [{}, '', ''], '']);
		const secondSave = saveServerSnapshot(
			store as never,
			storeUrl,
			encryptionKey,
		);
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(mockFetch).toHaveBeenCalledTimes(2);
		resolveFirstSave({
			headers: { get: () => '"1"' },
			ok: true,
			status: 200,
		});
		await Promise.all([firstSave, secondSave]);

		expect(mockFetch).toHaveBeenCalledTimes(3);
		expect(mockFetch.mock.calls[2][1].headers).toEqual({
			'If-Match': '"1"',
		});
	});

	it('sends a strong snapshot version when Cloudflare weakens the ETag', async () => {
		const storeUrl = 'https://example.com/versioned-store';
		mockFetch
			.mockResolvedValueOnce({
				headers: { get: () => 'W/"7"' },
				ok: true,
				text: () => Promise.resolve('null'),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"8"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		await loadServerSnapshot(store as never, storeUrl, encryptionKey);
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch.mock.calls[1][1].headers).toEqual({
			'If-Match': '"7"',
		});
	});

	it('reloads, merges, and retries after a version conflict', async () => {
		const storeUrl = 'https://example.com/conflicting-store';
		const remoteContent = [[{}, '', ''], [{}, '', ''], ''];
		const encryptedRemote = await encrypt(
			jsonStringWithUndefined(remoteContent),
			encryptionKey,
		);
		mockFetch
			.mockResolvedValueOnce({
				headers: { get: () => '"1"' },
				ok: true,
				text: () => Promise.resolve('null'),
			})
			.mockResolvedValueOnce({
				ok: false,
				status: 412,
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"2"' },
				ok: true,
				text: () => Promise.resolve(encryptedRemote),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"3"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		await loadServerSnapshot(store as never, storeUrl, encryptionKey);
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(store.applyMergeableChanges).toHaveBeenCalledWith(remoteContent);
		expect(mockFetch.mock.calls[3][1].headers).toEqual({
			'If-Match': '"2"',
		});
	});

	it('stops a conflict retry if the merged data cannot be migrated', async () => {
		const url = 'https://example.com/migration';
		const local = createMergeableStore().setValue('local', true);
		const remote = createMergeableStore().setValue('legacy', true);
		const encrypted = await encrypt(
			jsonStringWithUndefined(remote.getMergeableContent()),
			encryptionKey,
		);
		mockFetch
			.mockResolvedValueOnce(emptySnapshotResponse())
			.mockResolvedValueOnce({ ok: false, status: 412 })
			.mockResolvedValueOnce({
				...emptySnapshotResponse('"1"'),
				text: async () => encrypted,
			});
		const prepareMergedSnapshot = vi
			.fn()
			.mockRejectedValue(new Error('Migration failed'));
		await expect(
			saveServerSnapshot(local, url, encryptionKey, { prepareMergedSnapshot }),
		).rejects.toThrow('Migration failed');
		expect(local.getValue('legacy')).toBe(true);
		expect(prepareMergedSnapshot).toHaveBeenCalledOnce();
		expect(mockFetch).toHaveBeenCalledTimes(3);
	});

	it('retries repeated conflicts from competing devices', async () => {
		vi.spyOn(Math, 'random').mockReturnValue(0);
		const storeUrl = 'https://example.com/repeated-conflicts';
		const remoteContent = [[{}, '', ''], [{}, '', ''], ''];
		const encryptedRemote = await encrypt(
			jsonStringWithUndefined(remoteContent),
			encryptionKey,
		);
		mockFetch
			.mockResolvedValueOnce({
				headers: { get: () => '"1"' },
				ok: true,
				text: () => Promise.resolve('null'),
			})
			.mockResolvedValueOnce({ ok: false, status: 412 })
			.mockResolvedValueOnce({
				headers: { get: () => '"2"' },
				ok: true,
				text: () => Promise.resolve(encryptedRemote),
			})
			.mockResolvedValueOnce({ ok: false, status: 412 })
			.mockResolvedValueOnce({
				headers: { get: () => '"3"' },
				ok: true,
				text: () => Promise.resolve(encryptedRemote),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"4"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		await loadServerSnapshot(store as never, storeUrl, encryptionKey);
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch).toHaveBeenCalledTimes(6);
		expect(mockFetch.mock.calls[5][1].headers).toEqual({
			'If-Match': '"3"',
		});
	});

	it('skips the upload when content is unchanged since the last save', async () => {
		const storeUrl = 'https://example.com/unchanged-store';
		mockFetch.mockResolvedValueOnce(emptySnapshotResponse()).mockResolvedValue({
			headers: { get: () => '"1"' },
			ok: true,
			status: 200,
		});
		const store = createMockStore();

		await saveServerSnapshot(store as never, storeUrl, encryptionKey);
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch).toHaveBeenCalledTimes(2);
	});

	it('uploads again once the content changes', async () => {
		const storeUrl = 'https://example.com/changed-store';
		mockFetch.mockResolvedValueOnce(emptySnapshotResponse()).mockResolvedValue({
			headers: { get: () => '"1"' },
			ok: true,
			status: 200,
		});
		const store = createMockStore();

		await saveServerSnapshot(store as never, storeUrl, encryptionKey);
		store.getMergeableContent.mockReturnValue([[{}, '', ''], [{}, '', ''], '']);
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch).toHaveBeenCalledTimes(3);
	});

	it('retries an unchanged snapshot after a failed save', async () => {
		const storeUrl = 'https://example.com/failed-store';
		mockFetch
			.mockResolvedValueOnce(emptySnapshotResponse())
			.mockResolvedValueOnce({
				ok: false,
				status: 500,
				statusText: 'Internal Server Error',
				text: () => Promise.resolve(''),
			})
			.mockResolvedValueOnce({
				headers: { get: () => '"1"' },
				ok: true,
				status: 200,
			});
		const store = createMockStore();

		await expect(
			saveServerSnapshot(store as never, storeUrl, encryptionKey),
		).rejects.toThrow('Snapshot PUT failed (500)');
		await saveServerSnapshot(store as never, storeUrl, encryptionKey);

		expect(mockFetch).toHaveBeenCalledTimes(3);
	});

	it('throws when PUT snapshot fails', async () => {
		mockFetch.mockResolvedValueOnce(emptySnapshotResponse()).mockResolvedValue({
			ok: false,
			status: 500,
			statusText: 'Internal Server Error',
			text: () => Promise.resolve('{"error":"too large"}'),
		});
		const store = createMockStore();

		await expect(
			saveServerSnapshot(
				store as never,
				'https://example.com/failing-store',
				encryptionKey,
			),
		).rejects.toThrow('Snapshot PUT failed (500): {"error":"too large"}');
	});
});

describe('createEncryptedPartyKitSynchronizer', () => {
	let encryptionKey: CryptoKey;

	beforeEach(async () => {
		encryptionKey = await getEncryptionKey('test-room');
		mockCreateCustomSynchronizer.mockClear();
		mockCreateCustomSynchronizer.mockReturnValue({
			destroy: vi.fn(),
		});
	});

	it('initializes and provides send/receive callbacks', async () => {
		const connection = {
			addEventListener: vi.fn(),
			partySocketOptions: { host: 'localhost', room: 'room' },
			readyState: 1, // WebSocket.OPEN
			removeEventListener: vi.fn(),
			send: vi.fn(),
		};

		const store = createMockStore();
		await createEncryptedPartyKitSynchronizer(
			store as never,
			connection as never,
			encryptionKey,
		);

		expect(mockCreateCustomSynchronizer).toHaveBeenCalled();
		const [, send, registerReceive] =
			mockCreateCustomSynchronizer.mock.calls[0];

		// Test send
		await send('client-a', 'req-1', 1, { data: 'payload' });
		await waitForMockCallCount(connection.send as never, 1);
		expect(connection.send).toHaveBeenCalled();
		const sentMsg = connection.send.mock.calls[0][0];
		expect(sentMsg).toContain('client-a\n');

		// Test receive
		const mockReceive = vi.fn();
		registerReceive(mockReceive);
		expect(connection.addEventListener).toHaveBeenCalledWith(
			'message',
			expect.any(Function),
		);
		const listener = connection.addEventListener.mock.calls[0][1];

		const encryptedPayload = await encrypt(
			jsonStringWithUndefined(['req-2', 2, { response: 'ok' }]),
			encryptionKey,
		);
		await listener({ data: `sender-b\n${encryptedPayload}` });

		expect(mockReceive).toHaveBeenCalledWith('sender-b', 'req-2', 2, {
			response: 'ok',
		});
	});

	it('resolves if the open event is missed but readyState changes', async () => {
		vi.useFakeTimers();
		const connection = {
			addEventListener: vi.fn(),
			partySocketOptions: { host: 'localhost', room: 'room' },
			readyState: 0,
			removeEventListener: vi.fn(),
			send: vi.fn(),
		};
		const store = createMockStore();

		const synchronizerPromise = createEncryptedPartyKitSynchronizer(
			store as never,
			connection as never,
			encryptionKey,
		);
		connection.readyState = 1;
		await vi.advanceTimersByTimeAsync(25);

		await expect(synchronizerPromise).resolves.toBeDefined();
		vi.useRealTimers();
	});

	it('handles errors in send and receive', async () => {
		const onIgnoredError = vi.fn();
		const connection = {
			addEventListener: vi.fn(),
			partySocketOptions: { host: 'localhost', room: 'room' },
			readyState: 1,
			send: vi.fn(() => {
				throw new Error('send failed');
			}),
		};

		const store = createMockStore();
		await createEncryptedPartyKitSynchronizer(
			store as never,
			connection as never,
			encryptionKey,
			onIgnoredError,
		);

		const [, send, registerReceive] =
			mockCreateCustomSynchronizer.mock.calls[0];

		// Send error (async)
		await send('client-a', 'req-1', 1, { data: 'payload' });
		await waitForMockCallCount(onIgnoredError, 1);
		expect(onIgnoredError).toHaveBeenCalled();

		// Receive error (invalid data)
		registerReceive(vi.fn());
		const listener = connection.addEventListener.mock.calls[0][1];
		await listener({ data: 'sender-b\ninvalid-encrypted' });
		await waitForMockCallCount(onIgnoredError, 2);
		expect(onIgnoredError).toHaveBeenCalledTimes(2);
	});
});
