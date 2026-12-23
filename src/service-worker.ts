/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/**
 * Service worker myNotes (repris de myBooks) :
 * - app shell (build + fichiers statiques) en cache à l'installation ;
 * - pages et données (__data.json) : réseau d'abord, repli sur la dernière version en cache ;
 *   les données sont rangées sans le paramètre « x-sveltekit-invalidated » (une navigation hors
 *   ligne retrouve la page, d'où qu'on vienne) ; la mise en cache se fait après coup, sans
 *   retarder l'affichage (données envoyées en plusieurs morceaux) ;
 * - copie hors ligne (« warm », demandée par l'appli au plus toutes les 12 h) : pages de la
 *   pages listées par l'appli et images (branché à l'étape 7 : finitions) ;
 * - les mutations (POST…) ne sont jamais mises en cache ;
 * - pages d'authentification jamais mises en cache ;
 * - page jamais visitée hors ligne → /offline.html (ou page « Pas de connexion » de l'appli).
 */
import { build, files, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;
const SHELL = `shell-${version}`;
const PAGES = 'pages-v2';
const COVERS = 'covers-v1';
// Les écrans de démarrage iOS (un seul utile par appareil) et le scan de texte (/ocr, ~5 Mo,
// téléchargé au premier scan seulement) ne sont pas pré-téléchargés
const ASSETS = [
	...build,
	...files.filter(
		(f) => !f.startsWith('/splash/') && !f.startsWith('/ocr/') && !f.endsWith('.DS_Store')
	)
];
const OFFLINE_PAGE = '/offline.html';
const NO_CACHE = /^\/(login|register|forgot-password|reset-password|logout|profil\/avatar)/;
const COVER_HOSTS =
	/(^|\.)(books\.google\.com|googleusercontent\.com|openlibrary\.org|archive\.org)$/;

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
				if (key !== SHELL && key !== PAGES && key !== COVERS) await caches.delete(key);
			await sw.clients.claim();
		})()
	);
});

/** Clé de cache d'une page ou de ses données (sans les paramètres internes). */
function keyOf(u: URL): string {
	const s = new URLSearchParams(u.search);
	s.delete('x-sveltekit-invalidated');
	s.delete('x-sveltekit-trailing-slash');
	s.delete('hors-ligne');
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

sw.addEventListener('message', (event) => {
	// Déconnexion : on vide les données personnelles (pages et couvertures)
	if (event.data === 'clear-pages')
		event.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(COVERS)]));
	else if (event.data?.type === 'warm') event.waitUntil(warm(event.data, event.source));
});

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);

	// Couvertures : celles gardées pour le hors ligne d'abord, sinon le réseau
	if (
		req.destination === 'image' &&
		(COVER_HOSTS.test(url.hostname) ||
			(url.origin === location.origin && url.pathname.startsWith('/images/')))
	) {
		event.respondWith(
			caches
				.open(COVERS)
				.then((c) => c.match(req.url))
				.then((r) => r ?? fetch(req))
		);
		return;
	}
	if (url.origin !== location.origin) return;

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

	const isData = url.pathname.endsWith('/__data.json');
	if (!isNavigation && !isData) return;

	event.respondWith(
		(async () => {
			const key = keyOf(url);
			try {
				const res = await fetch(req);
				if (res.ok && res.type === 'basic' && !res.redirected) {
					const copy = res.clone();
					event.waitUntil(
						(async () => {
							if (isData && !(await usable(copy))) return;
							await (await caches.open(PAGES)).put(key, copy);
						})().catch(() => {})
					);
				}
				return res;
			} catch {
				const cached = await (await caches.open(PAGES)).match(key);
				if (cached) return cached;
				if (isNavigation) return offlinePage();
				return new Response('Hors ligne', {
					status: 503,
					headers: { 'Content-Type': 'text/plain; charset=utf-8' }
				});
			}
		})()
	);
});

async function offlinePage(): Promise<Response> {
	return (
		(await caches.match(OFFLINE_PAGE)) ??
		new Response('Hors ligne', {
			status: 503,
			headers: { 'Content-Type': 'text/plain; charset=utf-8' }
		})
	);
}

/** Adresse des données d'une page (« /dossiers/x?vue=lu » → « /dossiers/x/__data.json?vue=lu »). */
function dataUrl(path: string, light = false): URL {
	const u = new URL(path, location.origin);
	const d = new URL(
		`${u.pathname === '/' ? '' : u.pathname}/__data.json${u.search}`,
		location.origin
	);
	if (light) d.searchParams.set('hors-ligne', '1');
	return d;
}

type Warm = { pages: string[]; fiches: string[]; covers: string[] };

/**
 * Copie hors ligne : pages (rafraîchies à chaque fois), fiches et couvertures (seulement celles
 * qui manquent). 3 téléchargements à la fois ; s'arrête si le réseau tombe.
 */
async function warm(w: Warm, source: Client | MessagePort | ServiceWorker | null) {
	const pages = await caches.open(PAGES);
	const covers = await caches.open(COVERS);
	const opts: RequestInit = { credentials: 'same-origin' };
	const jobs: (() => Promise<void>)[] = [];
	// Page d'accueil complète (démarrage de l'appli hors ligne)
	jobs.push(async () => {
		const res = await fetch('/', opts);
		if (res.ok && !res.redirected) await pages.put('/', res);
	});
	for (const p of w.pages)
		jobs.push(async () => {
			const u = dataUrl(p);
			const res = await fetch(u, opts);
			if (res.ok && (await usable(res))) await pages.put(keyOf(u), res);
		});
	for (const p of w.fiches)
		jobs.push(async () => {
			const u = dataUrl(p, true);
			if (await pages.match(keyOf(u))) return;
			const res = await fetch(u, opts);
			if (res.ok && (await usable(res))) await pages.put(keyOf(u), res);
		});
	for (const c of w.covers)
		jobs.push(async () => {
			const key = c.startsWith('/') ? new URL(c, location.origin).href : c;
			if (await covers.match(key)) return;
			const res = await fetch(
				c.startsWith('/') ? c : `/couverture?u=${encodeURIComponent(c)}`,
				opts
			);
			if (res.ok) await covers.put(key, res);
		});
	let i = 0;
	let failed = 0;
	const worker = async () => {
		while (i < jobs.length && failed < 5) {
			const job = jobs[i++];
			try {
				await job();
			} catch {
				failed++; // réseau coupé : on s'arrête vite, on reprendra à la prochaine ouverture
			}
		}
	};
	await Promise.all([worker(), worker(), worker()]);
	(source as Client | null)?.postMessage?.({
		type: 'warm-done',
		ok: failed < 5,
		total: jobs.length
	});
}
