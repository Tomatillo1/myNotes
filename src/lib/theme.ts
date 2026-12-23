/** Thème de l'appli (Réglages › Apparence). Clair par défaut. */
export const THEMES = ['CLAIR', 'SOMBRE'] as const;
export type ThemeName = (typeof THEMES)[number];

/** Couleur de la barre d'état (meta theme-color) = fond de l'écran. */
export const THEME_COLOR: Record<ThemeName, string> = { CLAIR: '#ffffff', SOMBRE: '#101317' };

/** Applique le thème tout de suite (sans attendre le rechargement de la page). */
export function applyTheme(t: ThemeName) {
	const root = document.documentElement;
	if (t === 'SOMBRE') root.dataset.theme = 'sombre';
	else delete root.dataset.theme;
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[t]);
}
