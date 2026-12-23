/**
 * Appui long (≈ 0,5 s) sur un élément : ouvre un menu rapide. Le clic qui suit est annulé
 * pour ne pas ouvrir le dossier en même temps. Un mouvement du doigt (défilement) annule.
 */
export function longpress(node: HTMLElement, onlong: () => void) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let fired = false;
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
			onlong();
		}, 500);
	};
	const move = (e: PointerEvent) => {
		if (Math.hypot(e.clientX - x, e.clientY - y) > 8) cancel();
	};
	const click = (e: MouseEvent) => {
		if (fired) {
			e.preventDefault();
			e.stopPropagation();
			fired = false;
		}
	};
	// Menu contextuel natif (clic droit, appui long Android) remplacé par le nôtre
	const ctx = (e: Event) => {
		e.preventDefault();
		if (!fired) {
			fired = true;
			cancel();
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
		}
	};
}
