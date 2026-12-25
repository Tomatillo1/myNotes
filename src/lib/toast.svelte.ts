export type ToastData = {
	id: number;
	title: string;
	sub?: string;
	/** Erreur : icône rouge (« wifi » barré si `offline`) au lieu de la coche verte. */
	tone?: 'error' | 'offline';
	action?: { label: string; run: () => void };
	/** Une feuille est ouverte : en haut de l'écran, pour ne pas cacher ses boutons */
	top?: boolean;
};

let seq = 0;
export const toast = $state<{ current: ToastData | null }>({ current: null });
let timer: ReturnType<typeof setTimeout> | undefined;

/** Toast court ; un peu plus long s'il propose « Annuler », pour laisser le temps de taper. */
export function showToast(t: Omit<ToastData, 'id' | 'top'>, ms = t.action ? 5000 : 2000) {
	clearTimeout(timer);
	const top = document.documentElement.classList.contains('sheet-open');
	toast.current = { ...t, top, id: ++seq };
	timer = setTimeout(() => (toast.current = null), ms);
}

export function hideToast() {
	clearTimeout(timer);
	toast.current = null;
}
