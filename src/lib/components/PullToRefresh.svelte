<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Icon from './Icon.svelte';

	/**
	 * Tirer vers le bas en haut d'une page pour l'actualiser (l'appli installée n'a pas ce geste).
	 * Ignoré dans une feuille, un champ de saisie, ou si la page n'est pas tout en haut.
	 */
	const THRESHOLD = 70;
	let pull = $state(0);
	let refreshing = $state(false);
	let startY: number | null = null;

	function scroller(t: EventTarget | null): HTMLElement | null {
		const el = t instanceof Element ? t : null;
		if (!el || el.closest('.sheet, .overlay, input, textarea, select, .scanner, .crop, .tree-wrap'))
			return null;
		return el.closest('main.content');
	}

	$effect(() => {
		const start = (e: TouchEvent) => {
			const sc = scroller(e.target);
			startY = sc && sc.scrollTop <= 0 && !refreshing ? e.touches[0].clientY : null;
		};
		const move = (e: TouchEvent) => {
			if (startY === null) return;
			const dy = e.touches[0].clientY - startY;
			pull = dy > 0 ? Math.min(dy * 0.5, 110) : 0;
		};
		const end = async () => {
			if (startY === null) return;
			startY = null;
			if (pull >= THRESHOLD) {
				refreshing = true;
				pull = THRESHOLD;
				const t = Date.now();
				try {
					await invalidateAll();
				} finally {
					// Le rond reste au moins un instant (sinon on ne voit pas que ça a actualisé)
					await new Promise((r) => setTimeout(r, Math.max(0, 450 - (Date.now() - t))));
					refreshing = false;
					pull = 0;
				}
			} else pull = 0;
		};
		document.addEventListener('touchstart', start, { passive: true });
		document.addEventListener('touchmove', move, { passive: true });
		document.addEventListener('touchend', end);
		document.addEventListener('touchcancel', end);
		return () => {
			document.removeEventListener('touchstart', start);
			document.removeEventListener('touchmove', move);
			document.removeEventListener('touchend', end);
			document.removeEventListener('touchcancel', end);
		};
	});
</script>

{#if pull > 4 || refreshing}
	<div
		class="ptr"
		class:ready={pull >= THRESHOLD}
		class:spin={refreshing}
		style:transform="translate(-50%, {pull - 20}px)"
		role="status"
		aria-label={refreshing ? 'Actualisation…' : 'Tirer pour actualiser'}
	>
		<span style:transform={refreshing ? undefined : `rotate(${pull * 3}deg)`}
			><Icon name="undo" /></span
		>
	</div>
{/if}
