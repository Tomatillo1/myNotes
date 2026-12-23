export type ToastData = {
	id: number;
	title: string;
	sub?: string;
	/** Erreur : icône rouge (« wifi » barré si `offline`) au lieu de la coche verte. */
	tone?: 'error' | 'offline';
	action?: { label: string; run: () => void };
};

let seq = 0;
export const toast = $state<{ current: ToastData | null }>({ current: null });
let timer: ReturnType<typeof setTimeout> | undefined;

/** Toast court ; un peu plus long s'il propose « Annuler », pour laisser le temps de taper. */
export function showToast(t: Omit<ToastData, 'id'>, ms = t.action ? 5000 : 2000) {
	clearTimeout(timer);
	toast.current = { ...t, id: ++seq };
	timer = setTimeout(() => (toast.current = null), ms);
}

export function hideToast() {
	clearTimeout(timer);
	toast.current = null;
}
