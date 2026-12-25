/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * Service worker myNotes :
 * - appli (build + fichiers statiques) en cache à l'installation ;
 * - données des pages (__data.json) et accueil : réseau d'abord, sinon la copie de l'appareil
 *   (aussi quand le réseau ne répond pas en 5 s). L'appli est prévenue (« copie ») : elle passe
 *   en lecture seule ;
 * - la copie complète est faite par l'appli ouverte (src/lib/offline-copy.svelte.ts) : iOS coupe
 *   vite un service worker qui travaille seul ;
 * - seul le HTML de l'accueil est gardé, et seulement s'il va avec les fichiers de cette version ;
 *   une autre page rouverte sans réseau passe par « /?ouvrir=<page> » ;
 * - rien d'autre n'est gardé (envois, connexion, API).
 */
import { build, files, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;
const SHELL = `shell-${version}`;
const PAGES = 'pages-v2';
const COVERS = 'covers-v1';
/** Accueil (HTML) : lié aux fichiers de CETTE version de l'appli */
const HTML = `html-${version}`;
const SLOW = 5000;
// Les écrans de démarrage iOS (un seul utile par appareil) et le scan de texte (/ocr, ~5 Mo,
// téléchargé au premier scan seulement) ne sont pas pré-téléchargés
const ASSETS = [
	...build,
	...files.filter(
		(f) => !f.startsWith('/splash/') && !f.startsWith('/ocr/') && !f.endsWith('.DS_Store')
	)
];
const OFFLINE_PAGE = '/offline.html';
const NO_CACHE =
	/^\/(login|register|forgot-password|reset-password|logout|api|hors-ligne|profil\/avatar)/;
const PHOTO = /^\/(images\/|profil\/avatar)/;

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((c) => c.addAll(ASSETS))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys())
				if (key !== SHELL && key !== PAGES && key !== COVERS && key !== HTML)
					await caches.delete(key);
			await keepHome().catch(() => {});
			await sw.clients.claim();
		})()
	);
});

/** Clé de cache d'une page ou de ses données (sans les paramètres internes). */
function keyOf(u: URL): string {
	const s = new URLSearchParams(u.search);
	s.delete('x-sveltekit-invalidated');
	s.delete('x-sveltekit-trailing-slash');
	for (const p of ['voir', 'mot', 'nouveau', 'ouvrir']) s.delete(p);
	const q = s.toString();
	return u.pathname + (q ? `?${q}` : '');
}

/** Données complètes (la page n'est pas « sautée ») : réutilisables pour une autre navigation. */
async function usable(res: Response): Promise<boolean> {
	try {
		const first = (await res.clone().text()).split('\n', 1)[0];
		const d = JSON.parse(first);
		return d.type === 'data' && d.nodes?.at(-1)?.type !== 'skip';
	} catch {
		return false;
	}
}

/** Garde l'accueil, si tous les fichiers qu'il charge sont dans cette version (sinon : page blanche). */
async function keepHome(res?: Response) {
	const r = res ?? (await fetch('/', { credentials: 'same-origin' }));
	if (!r.ok || r.redirected) return;
	const refs = (await r.clone().text()).match(/_app\/immutable\/[\w./-]+\.(?:js|css)/g) ?? [];
	if (refs.every((x) => ASSETS.includes(`/${x}`))) await (await caches.open(HTML)).put('/', r);
}

const wait = (ms: number) =>
	new Promise<never>((_, no) => setTimeout(() => no(new Error('réseau lent')), ms));

async function tell(event: FetchEvent, message: { type: 'copie' | 'reseau'; path: string }) {
	const c = await sw.clients.get(event.clientId || event.resultingClientId);
	c?.postMessage(message);
}

sw.addEventListener('message', (event) => {
	// Déconnexion : plus rien de personnel sur l'appareil
	if (event.data === 'clear-pages')
		event.waitUntil(Promise.all([PAGES, COVERS, HTML].map((c) => caches.delete(c))));
	else if (event.data === 'accueil') event.waitUntil(keepHome().catch(() => {}));
});

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	const url = new URL(req.url);
	if (url.origin !== location.origin) return;
	if (req.method !== 'GET') {
		// Quelque chose va changer : l'appli mettra sa copie à jour un peu après
		if (!NO_CACHE.test(url.pathname) && event.clientId)
			event.waitUntil(
				sw.clients.get(event.clientId).then((c) => c?.postMessage({ type: 'modif' }))
			);
		return;
	}

	// Photos : une adresse ne change jamais de contenu, la copie de l'appareil d'abord
	if (req.destination === 'image' && PHOTO.test(url.pathname)) {
		event.respondWith(photo(req));
		return;
	}
	if (ASSETS.includes(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((r) => r ?? fetch(req)));
		return;
	}
	const isNavigation = req.mode === 'navigate';
	if (NO_CACHE.test(url.pathname)) {
		// Jamais en cache, mais une vraie page « hors ligne » plutôt que l'erreur du navigateur
		if (isNavigation) event.respondWith(fetch(req).catch(() => offlinePage()));
		return;
	}
	if (isNavigation) event.respondWith(openPage(event, url));
	else if (url.pathname.endsWith('/__data.json') && !url.searchParams.has('hors-ligne'))
		event.respondWith(pageData(event, url));
});

async function photo(req: Request): Promise<Response> {
	const c = await caches.open(COVERS);
	const kept = await c.match(req.url);
	if (kept) return kept;
	try {
		return await fetch(req);
	} catch (e) {
		// Miniature absente : la grande photo fait l'affaire (et inversement)
		const other = await c.match(req.url, { ignoreSearch: true });
		if (other) return other;
		throw e;
	}
}

/** Données d'une page : le réseau, sinon la copie. */
async function pageData(event: FetchEvent, url: URL): Promise<Response> {
	const pages = await caches.open(PAGES);
	const key = keyOf(url);
	const path = url.pathname.slice(0, -'/__data.json'.length) || '/';
	const net = fetch(event.request);
	event.waitUntil(
		net
			.then(async (res) => {
				if (!res.ok || res.redirected) return;
				const copy = res.clone();
				await tell(event, { type: 'reseau', path });
				if (await usable(copy)) await pages.put(key, copy);
			})
			.catch(() => {})
	);
	const kept = await pages.match(key);
	try {
		return (await (kept ? Promise.race([net, wait(SLOW)]) : net)).clone();
	} catch {
		await tell(event, { type: 'copie', path });
		return (
			kept ??
			new Response('Hors ligne', {
				status: 503,
				headers: { 'Content-Type': 'text/plain; charset=utf-8' }
			})
		);
	}
}

/** Ouverture ou rechargement d'une page entière. */
async function openPage(event: FetchEvent, url: URL): Promise<Response> {
	const key = keyOf(url);
	const home = await (await caches.open(HTML)).match('/');
	const data = await (
		await caches.open(PAGES)
	).match(
		`${url.pathname === '/' ? '' : url.pathname}/__data.json${key.includes('?') ? key.slice(key.indexOf('?')) : ''}`
	);
	const kept = home && (key === '/' || data || url.pathname === '/recherche');
	const net = fetch(event.request);
	try {
		const res = await (kept ? Promise.race([net, wait(SLOW)]) : net);
		if (key === '/' && !url.search) event.waitUntil(keepHome(res.clone()).catch(() => {}));
		return res;
	} catch {
		net.catch(() => {});
		if (!kept) return offlinePage();
		if (key === '/') return home;
		return Response.redirect(`/?ouvrir=${encodeURIComponent(url.pathname + url.search)}`, 302);
	}
}

async function offlinePage(): Promise<Response> {
	return (
		(await caches.match(OFFLINE_PAGE)) ??
		new Response('Hors ligne', {
			status: 503,
			headers: { 'Content-Type': 'text/plain; charset=utf-8' }
		})
	);
}
