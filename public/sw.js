// Service worker that lets the app start without a network connection.
//
// Pages are fetched from the network first and fall back to the cache, so an
// online device always gets the latest deploy. Build assets under
// /_next/static are immutable and served from the cache first. The worker is
// registered as /sw.js?v=<build id>, so every deploy installs a new worker
// that precaches the pages of that build and removes the previous cache.
//
// Only same-origin GET requests are handled. Requests to the sync relay and
// to other origins are never cached.

const VERSION = new URL(self.location.href).searchParams.get('v') ?? 'dev';
const CACHE_PREFIX = 'adameter-';
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const NAVIGATION_TIMEOUT_MS = 4000;

// Keep in sync with the routes in src/app (checked by service-worker-registration.test.ts).
const PAGES = [
	'/',
	'/diaper',
	'/events',
	'/feeding',
	'/growth',
	'/legal/imprint',
	'/legal/privacy-policy',
	'/settings',
	'/settings/appearance',
	'/settings/children',
	'/settings/data',
	'/settings/diapers',
	'/settings/sharing',
	'/statistics',
];

const STATIC_ASSET_PATTERN = /\/_next\/static\/[^\s"')\\]+/g;

async function precachePage(cache, page) {
	const response = await fetch(page, { cache: 'reload' });
	if (!response.ok) {
		throw new Error(`Precaching ${page} failed (${response.status})`);
	}
	const html = await response.clone().text();
	await cache.put(page, response);

	return html.match(STATIC_ASSET_PATTERN) ?? [];
}

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE_NAME);
			// Keep the previous worker active if the new build is incomplete.
			const assets = await Promise.all(
				PAGES.map((page) => precachePage(cache, page)),
			);
			await cache.addAll([...new Set(assets.flat()), '/manifest.json']);
			await self.skipWaiting();
		})(),
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const cacheNames = await caches.keys();
			await Promise.all(
				cacheNames
					.filter(
						(name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME,
					)
					.map((name) => caches.delete(name)),
			);
			await self.clients.claim();
		})(),
	);
});

async function handleNavigation(request) {
	try {
		// Leave the precached HTML paired with the assets from its own build.
		return await fetch(request, {
			signal: AbortSignal.timeout(NAVIGATION_TIMEOUT_MS),
		});
	} catch (error) {
		const cache = await caches.open(CACHE_NAME);
		const url = new URL(request.url);
		// Room invite links carry the room in the query, so match by path.
		const cached = await cache.match(url.pathname);
		if (cached) return cached;
		throw error;
	}
}

async function handleStaticAsset(request) {
	const cache = await caches.open(CACHE_NAME);
	const cached = await cache.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) {
		await cache.put(request, response.clone());
	}
	return response;
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	if (request.mode === 'navigate' && PAGES.includes(url.pathname)) {
		event.respondWith(handleNavigation(request));
		return;
	}

	// Server component payloads depend on router state headers. When they fail
	// offline, Next.js falls back to a full navigation served from the cache.
	if (request.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) {
		return;
	}

	if (url.pathname.startsWith('/_next/static/')) {
		event.respondWith(handleStaticAsset(request));
		return;
	}

	if (
		url.pathname === '/manifest.json' ||
		/^\/(maskable_)?icon[_-].*\.png$/.test(url.pathname)
	) {
		event.respondWith(handleStaticAsset(request));
	}
});
