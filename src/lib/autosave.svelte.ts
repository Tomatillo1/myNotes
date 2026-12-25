/**
 * Enregistrement automatique d'un document : les changements sont regroupés (0,8 s après la
 * dernière frappe), envoyés, et gardés sur l'appareil (localStorage) tant qu'ils ne sont pas
 * enregistrés : sans réseau, rien n'est perdu ; on réessaie dès que possible.
 */
import { patchDoc, type DocPatch } from '$lib/documents-client';

export type SaveState = 'saved' | 'saving' | 'pending' | 'offline' | 'error';
type Draft = DocPatch & { at: number };
const key = (id: string) => `mynotes:brouillon:${id}`;

export function readDraft(id: string, serverUpdatedAt: string): Draft | null {
	if (typeof localStorage === 'undefined' || typeof window === 'undefined') return null;
	try {
		const d = JSON.parse(localStorage.getItem(key(id)) ?? 'null') as Draft | null;
		if (d && d.at > Date.parse(serverUpdatedAt)) return d;
		localStorage.removeItem(key(id));
	} catch {
		/* stockage indisponible */
	}
	return null;
}

export function createAutosave(id: string, delay = 800) {
	const st = $state<{ state: SaveState }>({ state: 'saved' });
	let pending: DocPatch = {};
	let timer: ReturnType<typeof setTimeout> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let inflight: Promise<void> | null = null;
	/** Page venue de la copie hors ligne : rien ne part avant d'avoir comparé avec le serveur */
	let held = false;

	const store = () => {
		try {
			const old = JSON.parse(localStorage.getItem(key(id)) ?? '{}');
			localStorage.setItem(key(id), JSON.stringify({ ...old, ...pending, at: Date.now() }));
		} catch {
			/* stockage plein ou indisponible */
		}
	};

	async function flush(): Promise<void> {
		clearTimeout(timer);
		if (inflight) await inflight;
		if (held || !Object.keys(pending).length) return;
		const batch = pending;
		pending = {};
		st.state = 'saving';
		inflight = (async () => {
			try {
				await patchDoc(id, batch);
				if (!Object.keys(pending).length) {
					localStorage.removeItem(key(id));
					st.state = 'saved';
				}
			} catch (e) {
				pending = { ...batch, ...pending };
				st.state = navigator.onLine === false ? 'offline' : 'error';
				clearTimeout(retry);
				retry = setTimeout(flush, 5000);
				if ((e as Error).message.includes('introuvable')) {
					// Document supprimé ailleurs : inutile d'insister
					pending = {};
					localStorage.removeItem(key(id));
					clearTimeout(retry);
				}
			} finally {
				inflight = null;
			}
		})();
		await inflight;
	}

	function change(p: DocPatch) {
		pending = { ...pending, ...p };
		store();
		st.state = 'pending';
		clearTimeout(timer);
		timer = setTimeout(flush, delay);
	}

	const online = () => flush();
	const hide = () => {
		if (document.visibilityState === 'hidden') flush();
	};

	return {
		/** À appeler dans onMount (navigateur seulement). */
		start() {
			window.addEventListener('online', online);
			document.addEventListener('visibilitychange', hide);
			window.addEventListener('pagehide', online);
		},
		get state() {
			return st.state;
		},
		change,
		flush,
		hold(on: boolean) {
			held = on;
			if (!on) void flush();
		},
		destroy() {
			flush();
			clearTimeout(retry);
			window.removeEventListener('online', online);
			document.removeEventListener('visibilitychange', hide);
			window.removeEventListener('pagehide', online);
		}
	};
}
