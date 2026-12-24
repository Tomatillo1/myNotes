/**
 * iPhone : le clavier ne s'ouvre que si un champ reçoit le focus PENDANT le toucher. Quand le vrai
 * champ est sur la page suivante, un champ invisible prend le focus tout de suite, puis le passe.
 */
let ghost: HTMLInputElement | null = null;

export function holdKeyboard() {
	ghost?.remove();
	const el = document.createElement('input');
	el.setAttribute('aria-hidden', 'true');
	el.tabIndex = -1;
	// 16 px : en dessous, Safari zoome
	el.style.cssText =
		'position:fixed;top:80px;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0';
	document.body.append(el);
	el.focus({ preventScroll: true });
	ghost = el;
	setTimeout(() => el.remove(), 4000);
}

/** Vrai si on arrive d'un toucher qui attendait le clavier : le champ reçoit alors le focus. */
export function takeKeyboard(target: HTMLElement): boolean {
	if (!ghost?.isConnected) return false;
	target.focus({ preventScroll: true });
	ghost.remove();
	ghost = null;
	return true;
}
