<script lang="ts">
	import type { Quad } from '$lib/ocr';
	import Sheet from './Sheet.svelte';

	/**
	 * Avant le scan : cadre à 4 coins sur la photo, à ajuster au doigt (comme le scanner de Notes).
	 * Seule la zone encadrée est lue (et redressée si la photo est prise de biais) : plus de bords
	 * d'écran, d'ombres ni de texte en trop.
	 */
	type Props = { file: Blob | null; onclose: () => void; ondone: (quad: Quad) => void };
	let { file, onclose, ondone }: Props = $props();

	const FULL: Quad = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1]
	];
	let url = $state<string | null>(null);
	let size = $state<{ w: number; h: number } | null>(null);
	let quad = $state<Quad>(FULL.map((p) => [...p]) as Quad);
	let shown = $state(0); // largeur affichée (px) : taille des poignées
	let svg: SVGSVGElement | undefined = $state();
	let drag: { i: number; id: number } | null = null;

	$effect(() => {
		if (!file) return;
		const u = URL.createObjectURL(file);
		url = u;
		size = null;
		quad = FULL.map((p) => [...p]) as Quad;
		return () => {
			URL.revokeObjectURL(u);
			url = null;
		};
	});

	const W = $derived(size?.w ?? 1);
	const H = $derived(size?.h ?? 1);
	const r = $derived(shown ? (W / shown) * 15 : 0);
	const pts = $derived(quad.map(([u, v]) => [u * W, v * H]));
	const poly = $derived(pts.map((p) => p.join(',')).join(' '));

	function toImage(e: PointerEvent): [number, number] {
		const b = svg!.getBoundingClientRect();
		return [
			Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)),
			Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))
		];
	}

	function down(e: PointerEvent) {
		if (!svg || drag) return;
		const b = svg.getBoundingClientRect();
		const [u, v] = toImage(e);
		// Par défaut : toute la photo (rien n'est coupé sans qu'on le choisisse).
		// Coin le plus proche du doigt (à moins de 56 px à l'écran)
		let best = -1;
		let bestD = 56;
		quad.forEach(([qu, qv], i) => {
			const d = Math.hypot((qu - u) * b.width, (qv - v) * b.height);
			if (d < bestD) {
				bestD = d;
				best = i;
			}
		});
		if (best < 0) return;
		e.preventDefault();
		svg.setPointerCapture(e.pointerId);
		drag = { i: best, id: e.pointerId };
	}

	function move(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.id) return;
		e.preventDefault();
		const next = quad.map((p) => [...p]) as Quad;
		next[drag.i] = toImage(e);
		quad = next;
	}

	function up(e: PointerEvent) {
		if (drag && e.pointerId === drag.id) drag = null;
	}

	const full = $derived(quad.every((p, i) => p[0] === FULL[i][0] && p[1] === FULL[i][1]));
</script>

<Sheet open={!!file} label="Cadrer le texte" locked {onclose}>
	{#if url}
		<h3 class="sheet-title">Cadre le texte à lire</h3>
		<p class="sheet-note">
			Fais glisser les coins autour du texte. Le reste de la photo est ignoré.
		</p>
		<div
			class="crop-box"
			style:aspect-ratio={size ? `${size.w} / ${size.h}` : undefined}
			style:width={size ? `min(100%, calc(52vh * ${size.w / size.h}))` : undefined}
			bind:clientWidth={shown}
		>
			<img
				src={url}
				alt="À scanner"
				draggable="false"
				onload={(e) => {
					const im = e.currentTarget as HTMLImageElement;
					size = { w: im.naturalWidth, h: im.naturalHeight };
				}}
			/>
			{#if size}
				<svg
					bind:this={svg}
					class="crop-svg"
					viewBox="0 0 {W} {H}"
					preserveAspectRatio="none"
					role="application"
					aria-label="Cadre du texte : fais glisser les coins"
					onpointerdown={down}
					onpointermove={move}
					onpointerup={up}
					onpointercancel={up}
				>
					<path
						class="crop-mask"
						fill-rule="evenodd"
						d="M0 0H{W}V{H}H0Z M{pts.map((p) => p.join(' ')).join(' L')}Z"
					/>
					<polygon class="crop-edge" points={poly} />
					{#each pts as p, i (i)}
						<circle class="crop-handle" cx={p[0]} cy={p[1]} {r} />
					{/each}
				</svg>
			{/if}
		</div>
		<button
			type="button"
			class="btn btn-ghost crop-all"
			disabled={full}
			onclick={() => (quad = FULL.map((p) => [...p]) as Quad)}>Toute la photo</button
		>
		<div class="sheet-actions">
			<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
			<button
				type="button"
				class="btn btn-primary crop-go"
				disabled={!size}
				onclick={() => ondone(quad)}>Lire le texte</button
			>
		</div>
	{/if}
</Sheet>
