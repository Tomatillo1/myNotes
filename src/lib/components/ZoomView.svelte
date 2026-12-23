<script lang="ts">
	import Icon from './Icon.svelte';

	/**
	 * Image en plein écran : pincer pour zoomer, glisser pour se déplacer, double-toucher pour
	 * zoomer / revenir. Fermer avec ✕ (ou Échap).
	 */
	type Props = { src: string; alt: string; onclose: () => void };
	let { src, alt, onclose }: Props = $props();

	let scale = $state(1);
	let x = $state(0);
	let y = $state(0);
	let anim = $state(false);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- suivi des doigts, pas d'affichage
	const pts = new Map<number, { x: number; y: number }>();
	let start: { d: number; scale: number; cx: number; cy: number; x: number; y: number } | null =
		null;
	let lastTap = 0;

	const dist = () => {
		const [a, b] = [...pts.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};
	const center = () => {
		const [a, b] = [...pts.values()];
		return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	};

	function down(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
		anim = false;
		if (pts.size === 2) {
			const c = center();
			start = { d: dist(), scale, cx: c.x, cy: c.y, x, y };
		} else if (pts.size === 1) {
			start = { d: 0, scale, cx: e.clientX, cy: e.clientY, x, y };
			const now = Date.now();
			if (now - lastTap < 300) {
				anim = true;
				if (scale > 1) reset();
				else {
					const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
					scale = 2.5;
					x = -(e.clientX - r.left - r.width / 2) * 1.5;
					y = -(e.clientY - r.top - r.height / 2) * 1.5;
				}
				lastTap = 0;
			} else lastTap = now;
		}
	}
	function move(e: PointerEvent) {
		if (!pts.has(e.pointerId) || !start) return;
		pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pts.size === 2 && start.d) {
			const c = center();
			const s = Math.min(6, Math.max(1, (start.scale * dist()) / start.d));
			const k = s / start.scale;
			scale = s;
			x = start.x * k + (c.x - start.cx);
			y = start.y * k + (c.y - start.cy);
		} else if (pts.size === 1 && scale > 1) {
			x = start.x + e.clientX - start.cx;
			y = start.y + e.clientY - start.cy;
		}
	}
	function up(e: PointerEvent) {
		pts.delete(e.pointerId);
		if (pts.size === 1) {
			const [p] = [...pts.values()];
			start = { d: 0, scale, cx: p.x, cy: p.y, x, y };
		} else if (!pts.size) {
			start = null;
			if (scale <= 1.02) {
				anim = true;
				reset();
			}
		}
	}
	function reset() {
		scale = 1;
		x = 0;
		y = 0;
	}
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose();
	}
</script>

<svelte:window onkeydown={key} />

<div class="zoom" role="dialog" aria-modal="true" aria-label="Image en grand">
	<button type="button" class="zoom-close round-btn on-img" aria-label="Fermer" onclick={onclose}
		><Icon name="x" /></button
	>
	<div
		class="zoom-area"
		role="presentation"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
	>
		<img
			{src}
			{alt}
			draggable="false"
			class:anim
			style:transform="translate({x}px, {y}px) scale({scale})"
		/>
	</div>
	<p class="zoom-hint">Pince pour zoomer · touche deux fois</p>
</div>
