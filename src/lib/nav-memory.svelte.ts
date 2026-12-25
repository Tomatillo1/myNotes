/**
 * Mémoire de navigation, en RAM uniquement : remise à zéro au relancement de la PWA
 * ou au rafraîchissement de la page.
 * - filtres / tri de chaque liste (query string), réutilisés par la barre de navigation
 *   et le bouton retour ;
 * - position de défilement de chaque liste, restaurée quand on y revient ;
 * - « est-on déjà passé par une autre page de l'app ? » (le bouton retour peut alors
 *   faire un vrai history.back()).
 */
import { tick } from 'svelte';

export const LIST_PATHS = ['/', '/explorer'] as const;
export type ListPath = (typeof LIST_PATHS)[number];

export const navMemory = $state({
	/** Dernière query string (« ?themes=…&sort=… » ou « ») de chaque liste. */
	search: {} as Partial<Record<ListPath, string>>,
	/** Vrai dès qu'une navigation interne a eu lieu : l'historique contient une page de l'app. */
	inApp: false
});

/** Position de défilement par URL de liste (chemin + query). */
const scrollByUrl: Record<string, number> = {};

export function isListPath(path: string): path is ListPath {
	return (LIST_PATHS as readonly string[]).includes(path);
}

/** Chemin (déjà résolu) d'une liste + ses derniers filtres. */
export function withFilters(path: ListPath, resolved: string): string {
	return resolved + (navMemory.search[path] ?? '');
}

const FOLDER = /^\/dossiers\/[^/]+$/;

function scroller(): HTMLElement | null {
	return document.querySelector<HTMLElement>('main.content');
}

/** À appeler juste avant de quitter une page. */
export function rememberScroll(url: URL) {
	if (!isListPath(url.pathname) && !FOLDER.test(url.pathname)) return;
	const el = scroller();
	if (el) scrollByUrl[url.pathname + url.search] = el.scrollTop;
}

/** À appeler après chaque navigation. Un dossier ne retrouve sa position qu'au retour (`back`). */
export async function afterListNavigation(from: URL | null, to: URL, back = false) {
	if (from) navMemory.inApp = true;
	if (isListPath(to.pathname)) navMemory.search[to.pathname] = to.search;
	else if (!back || !FOLDER.test(to.pathname)) return;
	// Changement de filtres sur la même liste : on garde le comportement actuel.
	if (from?.pathname === to.pathname) return;
	const y = scrollByUrl[to.pathname + to.search];
	if (!y) return;
	await tick();
	requestAnimationFrame(() => {
		const el = scroller();
		if (el) el.scrollTop = y;
	});
}
