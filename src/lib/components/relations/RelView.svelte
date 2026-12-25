<script lang="ts">
	import { onMount } from 'svelte';
	import { colorHex } from '$lib/folders';
	import { bubbleInitials, DASH, nodeColor, type Graph } from '$lib/relations';

	/**
	 * Dessin des relations : bulles déplaçables au doigt, liens (couleur, trait, flèches),
	 * glisser le fond pour se déplacer, pincer pour zoomer. Un toucher sur une bulle ouvre sa fiche.
	 */
	type Props = {
		graph: Graph;
		/** Bulle dont la fiche est ouverte : entourée, ses liens en avant */
		selected: string | null;
		/** Bulle à montrer à l'ouverture (sinon tout le dessin) */
		start?: string | null;
		onopen: (id: string) => void;
		onmoved: (moves: { id: string; x: number; y: number }[]) => void;
	};
	let { graph, selected, start = null, onopen, onmoved }: Props = $props();

	const R = 28;
	let svg: SVGSVGElement | undefined = $state();
	let tf = $state({ x: 0, y: 0, k: 1 });
	// Position pendant un glissement (le reste vient du dessin enregistré)
	let dragPos = $state<{ id: string; x: number; y: number } | null>(null);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let zoom: any = null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let d3: any = null;

	const pos = (id: string) => {
		if (dragPos?.id === id) return dragPos;
		return graph.nodes.find((n) => n.id === id) ?? { x: 0, y: 0 };
	};

	/** Voisins de la bulle choisie (pour atténuer le reste). */
	const near = $derived.by(() => {
		if (!selected) return null;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- calcul local, recréé à chaque fois
		const s = new Set([selected]);
		for (const l of graph.links) {
			if (l.from === selected) s.add(l.to);
			if (l.to === selected) s.add(l.from);
		}
		return s;
	});

	/** Segments à dessiner : liens parallèles écartés, bouts arrêtés au bord des bulles. */
	const segs = $derived.by(() => {
		const types = new Map(graph.types.map((t) => [t.id, t]));
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- calcul local, recréé à chaque fois
		const groups = new Map<string, string[]>();
		for (const l of graph.links) {
			const k = l.from < l.to ? `${l.from}|${l.to}` : `${l.to}|${l.from}`;
			groups.set(k, [...(groups.get(k) ?? []), l.id]);
		}
		return graph.links.flatMap((l) => {
			const t = types.get(l.typeId);
			if (!t) return [];
			const a = pos(l.from);
			const b = pos(l.to);
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const len = Math.hypot(dx, dy) || 1;
			const ux = dx / len;
			const uy = dy / len;
			const k = l.from < l.to ? `${l.from}|${l.to}` : `${l.to}|${l.from}`;
			const g = groups.get(k)!;
			// Écart des liens parallèles, toujours mesuré dans le même sens pour la paire
			const sign = l.from < l.to ? 1 : -1;
			const off = (g.indexOf(l.id) - (g.length - 1) / 2) * 11 * sign;
			const nx = -uy * off;
			const ny = ux * off;
			const endA = R + 4 + (t.arrow === 'DEUX_SENS' ? 5 : 0);
			const endB = R + 4 + (t.arrow !== 'AUCUNE' ? 5 : 0);
			return [
				{
					id: l.id,
					t,
					x1: a.x + ux * endA + nx,
					y1: a.y + uy * endA + ny,
					x2: b.x - ux * endB + nx,
					y2: b.y - uy * endB + ny,
					px: -uy,
					py: ux,
					dim: !!near && !(l.from === selected || l.to === selected)
				}
			];
		});
	});

	onMount(() => {
		let dead = false;
		(async () => {
			d3 = await import('d3');
			if (dead) return;
			zoom = d3
				.zoom()
				.scaleExtent([0.15, 3])
				// Les gestes qui partent d'une bulle la déplacent (sauf la molette)
				.filter((e: Event) => e.type === 'wheel' || !(e.target as Element).closest?.('.rn'))
				.on('zoom', (e: { transform: { x: number; y: number; k: number } }) => {
					tf = { x: e.transform.x, y: e.transform.y, k: e.transform.k };
				});
			d3.select(svg).call(zoom).on('dblclick.zoom', null);
			if (graph.nodes.some((n) => n.id === start)) center(start!, 0);
			else fit(0);
		})();
		return () => {
			dead = true;
		};
	});

	function apply(x: number, y: number, k: number, ms: number) {
		if (!zoom || !d3) return;
		const t = d3.zoomIdentity.translate(x, y).scale(k);
		d3.select(svg).transition().duration(ms).call(zoom.transform, t);
	}

	const TOP = 34;
	const BOTTOM = 96;

	/** Tout le dessin dans l'écran (entre l'indication du haut et la légende). */
	export function fit(ms = 450) {
		const r = svg?.getBoundingClientRect();
		if (!r || !graph.nodes.length) return;
		const xs = graph.nodes.map((n) => n.x);
		const ys = graph.nodes.map((n) => n.y);
		const x0 = Math.min(...xs) - R - 50;
		const x1 = Math.max(...xs) + R + 50;
		const y0 = Math.min(...ys) - R - 8;
		const y1 = Math.max(...ys) + R + 28;
		const k = Math.max(
			0.02,
			Math.min(1.1, (r.width - 16) / (x1 - x0), (r.height - TOP - BOTTOM) / (y1 - y0))
		);
		// Bulles très éloignées : on autorise le recul qu'il faut pour toutes les voir
		zoom?.scaleExtent([Math.min(0.15, k), 3]);
		apply(
			r.width / 2 - ((x0 + x1) / 2) * k,
			TOP + (r.height - TOP - BOTTOM) / 2 - ((y0 + y1) / 2) * k,
			k,
			ms
		);
	}

	/** Met une bulle au centre (zoom lisible). */
	export function center(id: string, ms = 450) {
		const r = svg?.getBoundingClientRect();
		const n = graph.nodes.find((x) => x.id === id);
		if (!r || !n) return;
		const k = Math.max(tf.k, 0.9);
		apply(r.width / 2 - n.x * k, r.height * 0.4 - n.y * k, k, ms);
	}

	/**
	 * Si la bulle (et celle à laquelle elle vient d'être reliée) sort de l'écran ou passe sous la
	 * légende : on recentre sur elles deux.
	 */
	export function ensureVisible(id: string, partner?: string) {
		const r = svg?.getBoundingClientRect();
		const pts = [id, partner]
			.map((x) => graph.nodes.find((n) => n.id === x))
			.filter((n): n is (typeof graph.nodes)[number] => !!n);
		if (!r || !pts.length) return;
		const m = (R + 30) * tf.k;
		const out = pts.some((n) => {
			const sx = n.x * tf.k + tf.x;
			const sy = n.y * tf.k + tf.y;
			return sx < m || sx > r.width - m || sy < TOP + m || sy > r.height - BOTTOM - m;
		});
		if (!out) return;
		const cx = pts.reduce((a, n) => a + n.x, 0) / pts.length;
		const cy = pts.reduce((a, n) => a + n.y, 0) / pts.length;
		const span = Math.max(...pts.map((n) => Math.abs(n.x - cx))) * 2 + 2 * (R + 60);
		const k = Math.max(0.3, Math.min(Math.max(tf.k, 0.9), r.width / span));
		apply(r.width / 2 - cx * k, r.height * 0.4 - cy * k, k, 450);
	}

	/** « Ranger » : disposition automatique (forces), renvoie les nouvelles positions. */
	export async function arrange() {
		const f = d3 ?? (await import('d3'));
		const nodes = graph.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }));
		const links = graph.links.map((l) => ({ source: l.from, target: l.to }));
		const sim = f
			.forceSimulation(nodes)
			.force(
				'link',
				f
					.forceLink(links)
					.id((d: { id: string }) => d.id)
					.distance(150)
					.strength(0.7)
			)
			.force('charge', f.forceManyBody().strength(-520))
			.force('collide', f.forceCollide(72))
			.force('x', f.forceX(0).strength(0.07))
			.force('y', f.forceY(0).strength(0.07))
			.stop();
		for (let i = 0; i < 400; i++) sim.tick();
		return nodes.map((n) => ({ id: n.id, x: Math.round(n.x), y: Math.round(n.y) }));
	}

	// ---- Glisser une bulle (ou la toucher pour ouvrir sa fiche)
	let press: {
		id: string;
		sx: number;
		sy: number;
		nx: number;
		ny: number;
		pid: number;
		moved: boolean;
	} | null = null;

	function down(e: PointerEvent, id: string) {
		if (press) return;
		dragged = false;
		const n = graph.nodes.find((x) => x.id === id);
		if (!n) return;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		press = { id, sx: e.clientX, sy: e.clientY, nx: n.x, ny: n.y, pid: e.pointerId, moved: false };
	}
	function move(e: PointerEvent) {
		if (!press || e.pointerId !== press.pid) return;
		const dx = e.clientX - press.sx;
		const dy = e.clientY - press.sy;
		if (!press.moved && Math.hypot(dx, dy) < 7) return;
		press.moved = true;
		dragPos = { id: press.id, x: press.nx + dx / tf.k, y: press.ny + dy / tf.k };
	}
	function up(e: PointerEvent) {
		if (!press || e.pointerId !== press.pid) return;
		const p = press;
		press = null;
		if (p.moved && dragPos) {
			const m = { id: p.id, x: Math.round(dragPos.x), y: Math.round(dragPos.y) };
			onmoved([m]);
			dragged = true;
		}
		dragPos = null;
	}
	/**
	 * La fiche s'ouvre au « clic », pas au relâchement du doigt : le téléphone envoie le clic juste
	 * après, et il tombait sur le fond de la fiche à peine ouverte (→ elle se refermait).
	 */
	let dragged = false;
	function tap(id: string) {
		if (dragged) dragged = false;
		else onopen(id);
	}
</script>

<svg bind:this={svg} class="rel-canvas" role="application" aria-label="Dessin des relations">
	<defs>
		{#each graph.types as t (t.id)}
			<marker
				id="ar-{t.id}"
				viewBox="0 0 10 10"
				refX="7"
				refY="5"
				markerUnits="userSpaceOnUse"
				markerWidth="13"
				markerHeight="13"
				orient="auto-start-reverse"
			>
				<path d="M0,0 L10,5 L0,10 z" fill={colorHex(t.color)} />
			</marker>
		{/each}
		{#each graph.nodes as n (n.id)}
			{#if n.photo}
				<clipPath id="cp-{n.id}"><circle r={R} /></clipPath>
			{/if}
		{/each}
	</defs>
	<g transform="translate({tf.x},{tf.y}) scale({tf.k})">
		{#each segs as s (s.id)}
			{@const c = colorHex(s.t.color)}
			{@const ms = s.t.arrow === 'DEUX_SENS' ? `url(#ar-${s.t.id})` : undefined}
			{@const me = s.t.arrow !== 'AUCUNE' ? `url(#ar-${s.t.id})` : undefined}
			<g class="rl" class:dim={s.dim} data-type={s.t.name}>
				{#if s.t.style === 'DOUBLE'}
					{#each [-2.6, 2.6] as o (o)}
						<line
							x1={s.x1 + s.px * o}
							y1={s.y1 + s.py * o}
							x2={s.x2 + s.px * o}
							y2={s.y2 + s.py * o}
							stroke={c}
							stroke-width="1.8"
						/>
					{/each}
					<line
						x1={s.x1}
						y1={s.y1}
						x2={s.x2}
						y2={s.y2}
						stroke="transparent"
						stroke-width="1"
						marker-start={ms}
						marker-end={me}
					/>
				{:else}
					<line
						x1={s.x1}
						y1={s.y1}
						x2={s.x2}
						y2={s.y2}
						stroke={c}
						stroke-width={s.t.style === 'POINTILLES' ? 3.2 : 2.4}
						stroke-dasharray={s.t.style === 'POINTILLES' ? '0.1 6' : DASH[s.t.style]}
						stroke-linecap={s.t.style === 'POINTILLES' ? 'round' : 'butt'}
						marker-start={ms}
						marker-end={me}
					/>
				{/if}
			</g>
		{/each}
		{#each graph.nodes as n (n.id)}
			{@const p = pos(n.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<g
				class="rn"
				class:sel={selected === n.id}
				class:dim={!!near && !near.has(n.id)}
				class:dragging={dragPos?.id === n.id}
				transform="translate({p.x},{p.y})"
				role="button"
				tabindex="-1"
				aria-label={n.name}
				data-id={n.id}
				onclick={() => tap(n.id)}
				onpointerdown={(e) => down(e, n.id)}
				onpointermove={move}
				onpointerup={up}
				onpointercancel={up}
			>
				{#if selected === n.id}<circle class="rn-ring" r={R + 5} />{/if}
				<circle class="rn-dot" r={R} fill={nodeColor(n)} />
				{#if n.photo}
					<image
						href={n.photo}
						x={-R}
						y={-R}
						width={R * 2}
						height={R * 2}
						clip-path="url(#cp-{n.id})"
						preserveAspectRatio="xMidYMid slice"
					/>
				{:else}
					<text class="rn-ini" dy="0.35em">{bubbleInitials(n.name)}</text>
				{/if}
				<text class="rn-name" y={R + 18}
					>{n.name.length > 24 ? n.name.slice(0, 23) + '…' : n.name}</text
				>
			</g>
		{/each}
	</g>
</svg>
