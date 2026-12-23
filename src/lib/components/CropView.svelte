<script lang="ts">
	import { cropTo, releaseImage } from '$lib/photo';
	import Icon from './Icon.svelte';

	/**
	 * Recadrage plein écran : la photo glisse et zoome (deux doigts ou curseur) sous un cadre
	 * au bon format (2:3 pour une couverture, carré pour un dossier).
	 */
	type Props = {
		img: HTMLImageElement;
		aspect: number; // largeur / hauteur du cadre
		out: { w: number; h: number };
		title?: string;
		oncancel: () => void;
		ondone: (blob: Blob) => void;
	};
	let { img, aspect, out, title = 'Recadrer', oncancel, ondone }: Props = $props();

	let stage: HTMLDivElement | undefined = $state();
	let fw = $state(0);
	let fh = $state(0);
	let s = $state(1); // échelle (px écran par px d'image)
	let tx = $state(0); // position du coin haut-gauche de l'image dans le cadre
	let ty = $state(0);
	let busy = $state(false);
	const iw = $derived(img.naturalWidth);
	const ih = $derived(img.naturalHeight);
	const minS = $derived(fw && fh ? Math.max(fw / iw, fh / ih) : 1);
	const maxS = $derived(minS * 5);

	function clamp() {
		s = Math.min(maxS, Math.max(minS, s));
		tx = Math.min(0, Math.max(fw - iw * s, tx));
		ty = Math.min(0, Math.max(fh - ih * s, ty));
	}

	// Cadre aussi grand que possible ; photo centrée et remplissant le cadre
	$effect(() => {
		if (!stage) return;
		const box = stage;
		const fit = () => {
			const W = box.clientWidth - 40;
			const H = box.clientHeight - 40;
			const w = Math.min(W, H * aspect);
			const first = !fw;
			const old = { fw, fh, s, tx, ty };
			fw = w;
			fh = w / aspect;
			const m = Math.max(fw / iw, fh / ih);
			if (first) {
				s = m;
				tx = (fw - iw * s) / 2;
				ty = (fh - ih * s) / 2;
			} else {
				const k = fw / old.fw;
				s = old.s * k;
				tx = old.tx * k;
				ty = old.ty * k;
				clamp();
			}
		};
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(box);
		return () => ro.disconnect();
	});

	/** Zoom autour d'un point (coordonnées dans le cadre). */
	function zoomAt(next: number, cx: number, cy: number) {
		const n = Math.min(maxS, Math.max(minS, next));
		tx = cx - ((cx - tx) * n) / s;
		ty = cy - ((cy - ty) * n) / s;
		s = n;
		clamp();
	}

	// Doigts posés (pas besoin de réactivité : simple mémoire du geste)
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const pts = new Map<number, { x: number; y: number }>();
	let pinch: { d: number; s: number } | null = null;
	let frameEl: HTMLDivElement | undefined = $state();

	function local(e: PointerEvent) {
		const r = frameEl!.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	}
	function down(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		pts.set(e.pointerId, local(e));
		if (pts.size === 2) {
			const [a, b] = [...pts.values()];
			pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s };
		}
	}
	function move(e: PointerEvent) {
		const prev = pts.get(e.pointerId);
		if (!prev) return;
		const p = local(e);
		pts.set(e.pointerId, p);
		if (pts.size === 1) {
			tx += p.x - prev.x;
			ty += p.y - prev.y;
			clamp();
		} else if (pts.size === 2 && pinch) {
			const [a, b] = [...pts.values()];
			const d = Math.hypot(a.x - b.x, a.y - b.y);
			// Pincement + déplacement du milieu des deux doigts
			const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
			zoomAt((pinch.s * d) / pinch.d, mid.x, mid.y);
		}
	}
	function up(e: PointerEvent) {
		pts.delete(e.pointerId);
		if (pts.size < 2) pinch = null;
	}
	function wheel(e: WheelEvent) {
		e.preventDefault();
		const r = frameEl!.getBoundingClientRect();
		zoomAt(s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
	}

	async function done() {
		busy = true;
		try {
			const blob = await cropTo(img, { x: -tx / s, y: -ty / s, w: fw / s, h: fh / s }, out);
			ondone(blob);
		} finally {
			busy = false;
		}
	}

	$effect(() => () => releaseImage(img));
</script>

<div class="crop" role="dialog" aria-modal="true" aria-label={title}>
	<header class="crop-head">
		<button type="button" class="ico-btn" aria-label="Annuler" onclick={oncancel}
			><Icon name="x" /></button
		>
		<b>{title}</b>
		<span style="width:40px"></span>
	</header>
	<div class="crop-stage" bind:this={stage}>
		<div
			class="crop-frame"
			bind:this={frameEl}
			style:width="{fw}px"
			style:height="{fh}px"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
			onwheel={wheel}
			role="presentation"
		>
			<img
				src={img.src}
				alt=""
				draggable="false"
				style:width="{iw * s}px"
				style:height="{ih * s}px"
				style:transform="translate({tx}px, {ty}px)"
			/>
		</div>
	</div>
	<div class="crop-foot">
		<label class="crop-zoom">
			<Icon name="minus" />
			<input
				type="range"
				min={minS}
				max={maxS}
				step="any"
				value={s}
				aria-label="Zoom"
				oninput={(e) => zoomAt(Number(e.currentTarget.value), fw / 2, fh / 2)}
			/>
			<Icon name="plus" />
		</label>
		<p>Glisse pour déplacer, pince pour zoomer.</p>
		<button class="btn btn-primary" type="button" disabled={busy || !fw} onclick={done}
			>Valider</button
		>
	</div>
</div>
