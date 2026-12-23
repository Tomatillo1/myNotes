/**
 * Appui long (≈ 0,5 s) sur un élément : ouvre un menu rapide. Un mouvement du doigt
 * (défilement) annule.
 * Quand on relâche, le téléphone envoie un « clic » à ce qui est sous le doigt : le fond du
 * menu qui vient de s'ouvrir (→ il se refermait) ou le dossier (→ il s'ouvrait). Ce clic-là
 * est donc avalé partout dans la page.
 */
function swallowNextClick() {
	const eat = (e: Event) => {
		e.preventDefault();
		e.stopPropagation();
		e.stopImmediatePropagation();
		done();
	};
	const done = () => {
		document.removeEventListener('click', eat, true);
		clearTimeout(t);
	};
	document.addEventListener('click', eat, true);
	// Si aucun clic n'arrive (geste annulé), on n'avale pas le suivant
	const t = setTimeout(done, 1200);
	return done;
}

export function longpress(node: HTMLElement, onlong: () => void) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let fired = false;
	let stopSwallow: (() => void) | null = null;
	let x = 0;
	let y = 0;
	const cancel = () => clearTimeout(timer);
	const down = (e: PointerEvent) => {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		fired = false;
		x = e.clientX;
		y = e.clientY;
		timer = setTimeout(() => {
			fired = true;
			navigator.vibrate?.(10);
			stopSwallow = swallowNextClick();
			onlong();
		}, 500);
	};
	const move = (e: PointerEvent) => {
		if (Math.hypot(e.clientX - x, e.clientY - y) > 8) cancel();
	};
	const click = (e: MouseEvent) => {
		if (fired) {
			e.preventDefault();
			fired = false;
		}
	};
	// Tactile : on empêche carrément le clic du relâchement (plus rien à avaler ensuite,
	// le prochain toucher sur le menu compte normalement)
	const touchend = (e: TouchEvent) => {
		if (fired && e.cancelable) {
			e.preventDefault();
			stopSwallow?.();
			stopSwallow = null;
		}
	};
	// Menu contextuel natif (clic droit, appui long Android) remplacé par le nôtre
	const ctx = (e: Event) => {
		e.preventDefault();
		if (!fired) {
			fired = true;
			cancel();
			stopSwallow = swallowNextClick();
			onlong();
		}
	};
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointermove', move);
	node.addEventListener('pointerup', cancel);
	node.addEventListener('pointercancel', cancel);
	node.addEventListener('pointerleave', cancel);
	node.addEventListener('click', click, true);
	node.addEventListener('contextmenu', ctx);
	node.addEventListener('touchend', touchend, { passive: false });
	return {
		update(fn: () => void) {
			onlong = fn;
		},
		destroy() {
			cancel();
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointerup', cancel);
			node.removeEventListener('pointercancel', cancel);
			node.removeEventListener('pointerleave', cancel);
			node.removeEventListener('click', click, true);
			node.removeEventListener('contextmenu', ctx);
			node.removeEventListener('touchend', touchend);
		}
	};
}
