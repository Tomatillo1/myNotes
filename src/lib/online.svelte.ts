import { browser } from '$app/environment';

/**
 * État réseau. `navigator.onLine` dit seulement « un réseau existe » : dans un train, il existe
 * mais rien ne répond. Le service worker prévient quand il a dû servir la copie de l'appareil.
 */
export const network = $state({
	online: browser ? navigator.onLine : true,
	/** Pages affichées depuis la copie (peut-être en retard sur le serveur) : lecture seule */
	copies: {} as Record<string, boolean>
});

let ping: ReturnType<typeof setInterval> | undefined;

/** Plus de réponse : hors ligne, et on réessaie de temps en temps. */
export function goOffline() {
	network.online = false;
	clearInterval(ping);
	ping = setInterval(async () => {
		if (!navigator.onLine || document.visibilityState === 'hidden') return;
		try {
			const r = await fetch('/hors-ligne?ping', { signal: AbortSignal.timeout(5000) });
			if (r.ok) goOnline();
		} catch {
			/* toujours rien */
		}
	}, 8000);
}
function goOnline() {
	clearInterval(ping);
	network.online = true;
}

if (browser) {
	window.addEventListener('online', goOnline);
	window.addEventListener('offline', goOffline);
	navigator.serviceWorker?.addEventListener('message', (e) => {
		const { type, path } = (e.data ?? {}) as { type?: string; path?: string };
		if (type === 'copie') {
			network.copies[path!] = true;
			goOffline();
		} else if (type === 'reseau') {
			delete network.copies[path!];
			if (!network.online) goOnline();
		}
	});
}
