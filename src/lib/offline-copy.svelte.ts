/**
 * Copie hors ligne : garde sur l'appareil toutes mes notes et leurs photos. Seul ce qui a changé
 * est téléchargé, et ce qui a été supprimé est retiré. Faite par l'appli ouverte ; interrompue,
 * elle reprend là où elle en était à la prochaine ouverture.
 */
import { dataPath, withinBudget, type CopyList } from '$lib/offline-list';
import { goOffline, network } from '$lib/online.svelte';

const PAGES = 'pages-v2'; // mêmes noms que dans src/service-worker.ts
const PHOTOS = 'covers-v1';
const META = 'mynotes:copie';

type Info = { user: string; at: number; docs: number; bytes: number; full: boolean };
export const copy = $state({ busy: false, done: 0, total: 0, info: null as Info | null });

let stopped = false;
let again = false;
let dirty = false;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const usable = (body: string) => {
	try {
		const d = JSON.parse(body.split('\n', 1)[0]);
		return d.type === 'data' && !d.nodes.some((n: { type?: string } | null) => n?.type === 'error');
	} catch {
		return false;
	}
};

async function run() {
	if (stopped || !network.online || !navigator.serviceWorker?.controller || !('caches' in window))
		return;
	if (copy.busy) {
		again = true;
		return;
	}
	copy.busy = true;
	copy.done = copy.total = 0;
	dirty = false;
	last = Date.now();
	try {
		const r = await fetch('/hors-ligne');
		if (!r.ok || r.redirected) return;
		await download((await r.json()) as CopyList);
	} catch (e) {
		// Réseau coupé : on reprendra. Le reste (stockage refusé…) ne doit pas gêner l'appli.
		if (e instanceof TypeError) goOffline();
	} finally {
		copy.busy = false;
		if (again) {
			again = false;
			plan(1000);
		}
	}
}

async function download(list: CopyList) {
	if (copy.info && copy.info.user !== list.user) await wipe();
	const pages = await caches.open(PAGES);
	const photos = await caches.open(PHOTOS);
	const keep = withinBudget(list.images);
	let full = keep.length === list.images.length;
	let bytes = 0;

	// Ce qui n'existe plus ne reste pas sur l'appareil
	const wanted = new Set([...list.pages.map((p) => dataPath(p.path)), ...keep.map((i) => i.url)]);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- calcul local, rien à afficher
	const have = new Set<string>();
	for (const c of [pages, photos])
		for (const k of await c.keys()) {
			const u = new URL(k.url);
			if (wanted.has(u.pathname + u.search)) have.add(u.pathname + u.search);
			else await c.delete(k);
		}

	const jobs: (() => Promise<void>)[] = [];
	let home = false;
	for (const p of list.pages) {
		const key = dataPath(p.path);
		const old = have.has(key) ? await pages.match(key) : undefined;
		if (old?.headers.get('x-copie') === p.v) {
			bytes += Number(old.headers.get('x-poids')) || 0;
			continue;
		}
		if (p.path === '/') home = true;
		jobs.push(async () => {
			const r = await fetch(`${key}${key.includes('?') ? '&' : '?'}hors-ligne=1`);
			const body = await r.text();
			if (!r.ok || !usable(body)) return void (full = false);
			const size = new Blob([body]).size;
			if (stopped) return;
			await pages.put(
				key,
				new Response(body, {
					headers: {
						'Content-Type': 'application/json',
						'x-copie': p.v,
						'x-poids': String(size)
					}
				})
			);
			bytes += size;
		});
	}
	for (const i of keep) {
		if (have.has(i.url)) {
			bytes += i.bytes;
			continue;
		}
		jobs.push(async () => {
			const r = await fetch(i.url);
			if (!r.ok) return void (full = false);
			if (stopped) return;
			await photos.put(i.url, r);
			bytes += i.bytes;
		});
	}
	copy.total = jobs.length;

	let n = 0;
	let failed: unknown = null;
	const worker = async () => {
		while (n < jobs.length && !failed && !stopped) {
			const job = jobs[n++];
			try {
				await job();
				copy.done++;
			} catch (e) {
				failed = e;
			}
		}
	};
	await Promise.all([worker(), worker(), worker(), worker()]);
	if (stopped) return;
	if (home || !(await caches.match('/')))
		navigator.serviceWorker.controller?.postMessage('accueil');
	save({ user: list.user, at: Date.now(), docs: list.docs, bytes, full: full && !failed });
	if (failed) throw failed;
}

function save(info: Info) {
	copy.info = info;
	try {
		localStorage.setItem(META, JSON.stringify(info));
	} catch {
		/* stockage plein */
	}
}

function plan(ms: number) {
	clearTimeout(timer);
	timer = setTimeout(run, ms);
}

/** Efface la copie (déconnexion, autre compte). */
export async function wipe() {
	copy.info = null;
	localStorage.removeItem(META);
	if (!('caches' in window)) return;
	for (const k of await caches.keys())
		if (k === PAGES || k === PHOTOS || k.startsWith('html-')) await caches.delete(k);
}
export function stopCopy() {
	stopped = true;
	clearTimeout(timer);
	navigator.serviceWorker?.controller?.postMessage('clear-pages');
	void wipe();
}

/** À lancer une fois, quand l'appli est ouverte et connectée. */
export function startCopy() {
	stopped = false;
	try {
		copy.info = JSON.parse(localStorage.getItem(META) ?? 'null');
	} catch {
		/* illisible : refaite */
	}
	const sw = navigator.serviceWorker;
	if (!sw) return () => {};
	void navigator.storage?.persist?.().catch(() => {});
	// Modification : on attend une pause, puis on met la copie à jour
	const message = (e: MessageEvent) => {
		if (e.data?.type !== 'modif') return;
		dirty = true;
		plan(4000);
	};
	const visible = () => {
		if (document.visibilityState === 'hidden') {
			if (dirty) void run();
		} else if (Date.now() - last > 60_000) plan(1500);
	};
	const soon = () => plan(1500);
	sw.addEventListener('message', message);
	sw.addEventListener('controllerchange', soon);
	document.addEventListener('visibilitychange', visible);
	window.addEventListener('online', soon);
	plan(2500);
	return () => {
		clearTimeout(timer);
		sw.removeEventListener('message', message);
		sw.removeEventListener('controllerchange', soon);
		document.removeEventListener('visibilitychange', visible);
		window.removeEventListener('online', soon);
	};
}
