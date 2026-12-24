<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { fade } from 'svelte/transition';

	type Props = {
		open: boolean;
		label: string;
		onclose: () => void;
		confirm?: boolean;
		/**
		 * Fenêtre avec une saisie à ne pas perdre (texte scanné, photos à légender) : ne se ferme
		 * qu'avec la croix ou les boutons (pas en glissant, ni en touchant à côté).
		 */
		locked?: boolean;
		children: Snippet;
	};
	let { open, label, onclose, confirm = false, locked = false, children }: Props = $props();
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
		if (locked) return;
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

	// --- Pas de défilement derrière la feuille (sur iPhone, le doigt faisait bouger la page) ---
	// Classe sur <html> tant qu'au moins une feuille est ouverte (feuilles empilées : compteur),
	// et tout glissement hors de la partie défilante de la feuille est bloqué.
	let overlay: HTMLDivElement | undefined = $state();
	$effect(() => {
		if (!open || !overlay) return;
		const root = document.documentElement;
		const n = Number(root.dataset.sheets ?? 0) + 1;
		root.dataset.sheets = String(n);
		root.classList.add('sheet-open');
		const el = overlay;
		const block = (e: TouchEvent) => {
			if (!e.cancelable) return;
			const t = e.target as HTMLElement;
			const box = sheet;
			if (t.closest('input[type="range"]')) return;
			// Dans la feuille : on laisse défiler seulement si elle a de quoi défiler
			if (box && box.contains(t)) {
				let node: HTMLElement | null = t;
				while (node && node !== box.parentElement) {
					if (
						node.scrollHeight > node.clientHeight + 1 &&
						/auto|scroll/.test(getComputedStyle(node).overflowY)
					)
						return;
					node = node.parentElement;
				}
			}
			e.preventDefault();
		};
		el.addEventListener('touchmove', block, { passive: false });
		return () => {
			el.removeEventListener('touchmove', block);
			const left = Number(root.dataset.sheets ?? 1) - 1;
			root.dataset.sheets = String(Math.max(0, left));
			if (left <= 0) root.classList.remove('sheet-open');
		};
	});

	// --- Clavier du téléphone : la feuille reste dans la zone visible, au-dessus du clavier ---
	// Safari (iPhone) ne réduit pas la page quand le clavier s'ouvre : il la décale et la recouvre.
	// La couche de la feuille est donc fixée sur la zone réellement visible (visualViewport) :
	// son haut suit le décalage, sa hauteur la place laissée par le clavier. Mise à jour au plus
	// une fois par image, et seulement si la zone a bougé : pas de va-et-vient avec Safari
	// (avant : marges recalculées + défilement forcé à chaque événement → la feuille tremblait).
	let vvTop = $state(0);
	let vvHeight = $state<number | null>(null);
	$effect(() => {
		const vv = window.visualViewport;
		const box = sheet;
		if (!open || !vv || !box) return;
		let frame = 0;
		let lastTop = -1;
		let lastH = -1;
		let lastKeyboard = false;
		const apply = () => {
			frame = 0;
			// Variables locales : ne pas relire l'état ici (sinon l'effet en dépendrait et bouclerait)
			const top = Math.max(0, Math.round(vv.offsetTop));
			const h = Math.round(vv.height);
			const keyboard = window.innerHeight - h > 120;
			if (Math.abs(top - lastTop) > 1 || Math.abs(h - lastH) > 1) {
				lastTop = top;
				lastH = h;
				vvTop = top;
				vvHeight = keyboard ? h : null;
			}
			// Le clavier vient de s'ouvrir : le champ en cours de saisie remonte DANS la feuille
			// (sans faire défiler la page, ce qui relancerait Safari)
			if (keyboard && !lastKeyboard) requestAnimationFrame(() => revealField(box));
			lastKeyboard = keyboard;
		};
		const update = () => {
			if (!frame) frame = requestAnimationFrame(apply);
		};
		apply();
		vv.addEventListener('resize', update);
		vv.addEventListener('scroll', update);
		const onFocus = (e: FocusEvent) => {
			if (lastKeyboard && (e.target as Element)?.matches?.('input, textarea'))
				requestAnimationFrame(() => revealField(box));
		};
		box.addEventListener('focusin', onFocus);
		return () => {
			cancelAnimationFrame(frame);
			vv.removeEventListener('resize', update);
			vv.removeEventListener('scroll', update);
			box.removeEventListener('focusin', onFocus);
			vvTop = 0;
			vvHeight = null;
		};
	});

	/** Fait défiler la feuille (et elle seule) pour que le champ actif soit bien visible. */
	function revealField(box: HTMLElement) {
		const el = document.activeElement as HTMLElement | null;
		if (!el || !box.contains(el) || !el.matches('input, textarea, select')) return;
		const r = el.getBoundingClientRect();
		const b = box.getBoundingClientRect();
		const margin = 16;
		if (r.bottom > b.bottom - margin) box.scrollTop += r.bottom - b.bottom + margin;
		else if (r.top < b.top + margin) box.scrollTop -= b.top + margin - r.top;
	}

	// Ouverture : pas de clavier automatique (il ne sort que quand on touche un champ).
	// Le focus va à un bouton ou à la feuille elle-même (lecteurs d'écran, touche Tab).
	$effect(() => {
		if (!open || !sheet) return;
		const prev = document.activeElement as HTMLElement | null;
		const first = sheet.querySelector<HTMLElement>(
			'input[type="radio"]:checked, input[type="checkbox"], button:not([disabled]), [href]'
		);
		// untrack : déplacer le focus déclenche du code ailleurs (ex. l'éditeur de texte qui perd
		// le focus et met à jour son état) ; sans untrack, cet effet en dépendrait et le focus
		// ferait le ping-pong à l'infini (page figée).
		untrack(() => (first ?? sheet!).focus({ preventScroll: true }));
		return () => untrack(() => prev?.focus?.({ preventScroll: true }));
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
		bind:this={overlay}
		class="overlay"
		class:kb={vvHeight !== null}
		style:top={vvTop ? `${vvTop}px` : undefined}
		style:height={vvHeight !== null ? `${vvHeight}px` : undefined}
		onclick={(e) => !locked && e.target === e.currentTarget && onclose()}
		out:fade={{ duration: 150 }}
	>
		<div
			bind:this={sheet}
			class="sheet"
			tabindex="-1"
			class:confirm
			class:locked
			role={confirm ? 'alertdialog' : 'dialog'}
			aria-modal="true"
			aria-label={label}
			class:dragging
			style:transform={dy ? `translateY(${dy}px)` : undefined}
		>
			{#if locked}
				<button type="button" class="sheet-x" aria-label="Fermer" onclick={onclose}
					><svg viewBox="0 0 24 24" aria-hidden="true"
						><path
							d="M6 6l12 12M18 6L6 18"
							stroke="currentColor"
							stroke-width="2.2"
							stroke-linecap="round"
						/></svg
					></button
				>
			{/if}
			<div
				class="grab-zone"
				class:hidden={locked}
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
