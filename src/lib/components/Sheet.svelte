<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';

	type Props = {
		open: boolean;
		label: string;
		onclose: () => void;
		confirm?: boolean;
		children: Snippet;
	};
	let { open, label, onclose, confirm = false, children }: Props = $props();
	let sheet: HTMLDivElement | undefined = $state();

	// --- Glisser vers le bas pour fermer (poignée, ou contenu déjà en haut du défilement) ---
	const CLOSE_DISTANCE = 100; // px
	const CLOSE_VELOCITY = 0.5; // px/ms
	let dy = $state(0);
	let dragging = $state(false);
	let tracking = false;
	let fromHandle = false;
	let startY = 0;
	let last = { y: 0, t: 0 };
	let velocity = 0;

	function begin(y: number, handle: boolean) {
		tracking = true;
		fromHandle = handle;
		startY = y;
		last = { y, t: performance.now() };
		velocity = 0;
	}

	/** Renvoie true si le geste est pris en charge (l'appelant bloque alors le défilement). */
	function move(y: number): boolean {
		if (!tracking || !sheet) return false;
		const d = y - startY;
		if (!dragging) {
			if (Math.abs(d) < 6) return false;
			// Vers le haut, ou contenu en cours de défilement : on laisse faire le navigateur
			if (d < 0 || (!fromHandle && sheet.scrollTop > 0)) {
				tracking = false;
				return false;
			}
			dragging = true;
		}
		const t = performance.now();
		if (t > last.t) velocity = (y - last.y) / (t - last.t);
		last = { y, t };
		dy = Math.max(0, d);
		return true;
	}

	function end() {
		tracking = false;
		if (!dragging) return;
		dragging = false;
		if (dy > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY) onclose();
		else dy = 0;
	}

	// Tactile : écouteur non passif pour pouvoir empêcher le défilement pendant le glissement
	$effect(() => {
		if (!sheet) return;
		const el = sheet;
		const start = (e: TouchEvent) => {
			const target = e.target as HTMLElement;
			if (e.touches.length !== 1 || target.closest('input[type="range"]')) return;
			begin(e.touches[0].clientY, !!target.closest('.grab-zone'));
		};
		const mv = (e: TouchEvent) => {
			if (move(e.touches[0].clientY) && e.cancelable) e.preventDefault();
		};
		el.addEventListener('touchstart', start, { passive: true });
		el.addEventListener('touchmove', mv, { passive: false });
		el.addEventListener('touchend', end);
		el.addEventListener('touchcancel', end);
		return () => {
			el.removeEventListener('touchstart', start);
			el.removeEventListener('touchmove', mv);
			el.removeEventListener('touchend', end);
			el.removeEventListener('touchcancel', end);
		};
	});

	// Souris : uniquement depuis la poignée
	function onHandleDown(e: PointerEvent) {
		if (e.pointerType !== 'mouse' || e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		begin(e.clientY, true);
	}
	function onHandleMove(e: PointerEvent) {
		if (e.pointerType === 'mouse') move(e.clientY);
	}
	function onHandleUp(e: PointerEvent) {
		if (e.pointerType === 'mouse') end();
	}

	$effect(() => {
		if (open) dy = 0;
	});

	// --- Clavier de l'iPhone : la feuille reste au-dessus du clavier ---
	// Safari ne réduit pas la page quand le clavier s'ouvre : il la décale et la recouvre.
	// On lit la zone réellement visible (visualViewport) et on y cale la feuille.
	let vvTop = $state(0);
	let vvBottom = $state(0);
	$effect(() => {
		const vv = window.visualViewport;
		const box = sheet;
		if (!open || !vv || !box) return;
		const update = () => {
			// Variables locales : ne pas relire l'état ici (sinon l'effet en dépendrait et bouclerait)
			const top = Math.max(0, vv.offsetTop);
			const bottom = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
			vvTop = top;
			vvBottom = bottom;
			// Le champ en cours de saisie reste visible dans la feuille
			const el = document.activeElement as HTMLElement | null;
			if (bottom > 0 && el && box?.contains(el) && el.matches('input, textarea, select'))
				requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
		};
		update();
		vv.addEventListener('resize', update);
		vv.addEventListener('scroll', update);
		return () => {
			vv.removeEventListener('resize', update);
			vv.removeEventListener('scroll', update);
			vvTop = vvBottom = 0;
		};
	});

	$effect(() => {
		if (!open || !sheet) return;
		const prev = document.activeElement as HTMLElement | null;
		const first = sheet.querySelector<HTMLElement>(
			'input:checked, input, button, [href], select, textarea'
		);
		first?.focus({ preventScroll: true });
		return () => prev?.focus?.({ preventScroll: true });
	});

	function onkeydown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			onclose();
		}
		if (e.key === 'Tab' && sheet) {
			const items = [
				...sheet.querySelectorAll<HTMLElement>('input, button, [href], select, textarea')
			].filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
			if (!items.length) return;
			const [a, z] = [items[0], items[items.length - 1]];
			if (e.shiftKey && document.activeElement === a) {
				e.preventDefault();
				z.focus();
			} else if (!e.shiftKey && document.activeElement === z) {
				e.preventDefault();
				a.focus();
			}
		}
	}
</script>

<svelte:window {onkeydown} />

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="overlay"
		style:padding-top={vvTop ? `${vvTop}px` : undefined}
		style:padding-bottom={vvBottom ? `${vvBottom}px` : undefined}
		onclick={(e) => e.target === e.currentTarget && onclose()}
		out:fade={{ duration: 150 }}
	>
		<div
			bind:this={sheet}
			class="sheet"
			class:confirm
			role={confirm ? 'alertdialog' : 'dialog'}
			aria-modal="true"
			aria-label={label}
			class:dragging
			style:transform={dy ? `translateY(${dy}px)` : undefined}
		>
			<div
				class="grab-zone"
				aria-hidden="true"
				onpointerdown={onHandleDown}
				onpointermove={onHandleMove}
				onpointerup={onHandleUp}
				onpointercancel={onHandleUp}
			>
				<span class="grab"></span>
			</div>
			{@render children()}
		</div>
	</div>
{/if}
