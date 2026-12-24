<script lang="ts">
	import { onMount } from 'svelte';
	import { colorHex } from '$lib/folders';
	import { initials, lifespan, rootAncestor, toChartData, type Tree } from '$lib/tree';

	/**
	 * Dessin de l'arbre (family-chart, D3) : centré sur une personne (ancêtres au-dessus,
	 * descendants en dessous, frères et sœurs à côté). Toucher quelqu'un le recentre ; toucher
	 * la personne centrale ouvre sa fiche ; son « + » ajoute un proche. Glisser / pincer pour se
	 * déplacer. « Voir tout » : depuis l'ancêtre le plus ancien, tout l'arbre à l'écran.
	 */
	type Props = {
		tree: Tree;
		main: string;
		onmain: (id: string) => void;
		onopen: (id: string) => void;
		onplus: (id: string) => void;
	};
	let { tree, main, onmain, onopen, onplus }: Props = $props();

	let el: HTMLDivElement | undefined = $state();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- objet family-chart non typé ici
	let chart: any = null;
	let ready = $state(false);
	const SCALE = 0.85;

	const esc = (s: string) =>
		s.replace(
			/[&<>"']/g,
			(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
		);

	function cardHtml(id: string, isMain: boolean) {
		const p = tree.people.find((x) => x.id === id);
		if (!p) return '';
		const fam = tree.families.find((f) => f.id === p.familyId);
		const color = fam ? colorHex(fam.color) : 'var(--tree-none)';
		const sub = p.title || lifespan(p);
		const av = p.photo
			? `<img src="${esc(p.photo)}?mini" alt="">`
			: `<span>${esc(initials(p.name))}</span>`;
		return `<div class="tc${isMain ? ' main' : ''}" style="--fam:${color}" data-pid="${esc(p.id)}">
			<i class="tc-band"></i>
			<span class="tc-av">${av}</span>
			<b class="tc-name">${esc(p.name)}</b>
			${sub ? `<small class="tc-sub">${esc(sub)}</small>` : ''}
			${isMain ? '<span class="tc-plus" role="button" aria-label="Ajouter un proche">+</span>' : ''}
		</div>`;
	}

	const CARD = { w: 138, h: 118 };

	/**
	 * Cadrage fait ici (celui de family-chart ignore la taille des cartes et décale la vue) :
	 * « center » = personne centrale lisible, un peu au-dessus du milieu (la légende est en bas) ;
	 * « fit » = tout ce qui est dessiné, entre l'indication du haut et la légende.
	 */
	// Dernier cadrage : après une modification, on le refait (la personne centrale peut avoir bougé)
	let lastPlace: 'center' | 'fit' = 'center';
	async function place(mode: 'center' | 'fit' | 'none', ms: number) {
		if (mode === 'none') mode = lastPlace;
		lastPlace = mode;
		if (!chart) return;
		const d3 = await import('d3');
		const nodes: { x: number; y: number; data: { main?: boolean } }[] =
			chart.store.getTree()?.data ?? [];
		if (!nodes.length) return;
		const svg: SVGElement & { __zoomObj?: unknown } = chart.svg;
		const host = (svg.__zoomObj ? svg : svg.parentNode) as Element & {
			__zoomObj: import('d3').ZoomBehavior<Element, unknown>;
		};
		const r = svg.getBoundingClientRect();
		const top = 34;
		const bottom = 96;
		let k: number;
		let cx: number;
		let cy: number;
		if (mode === 'center') {
			const m: { x: number; y: number } = chart.store.getTreeMainDatum() ?? nodes[0];
			k = SCALE;
			cx = m.x;
			cy = m.y;
		} else {
			const xs = nodes.map((n) => n.x);
			const ys = nodes.map((n) => n.y);
			const [x0, x1] = [Math.min(...xs) - CARD.w / 2, Math.max(...xs) + CARD.w / 2];
			const [y0, y1] = [Math.min(...ys) - CARD.h / 2, Math.max(...ys) + CARD.h / 2];
			k = Math.min(SCALE, (r.width - 24) / (x1 - x0), (r.height - top - bottom) / (y1 - y0));
			cx = (x0 + x1) / 2;
			cy = (y0 + y1) / 2;
		}
		const ty = mode === 'center' ? r.height * 0.44 : top + (r.height - top - bottom) / 2;
		const t = d3.zoomIdentity.translate(r.width / 2 - cx * k, ty - cy * k).scale(k);
		d3.select<Element, unknown>(host).transition().duration(ms).call(host.__zoomObj.transform, t);
	}

	function render(position: 'center' | 'fit' | 'none', instant = false) {
		if (!chart) return;
		chart.updateData(toChartData(tree));
		if (main && tree.people.some((p) => p.id === main)) chart.updateMainId(main);
		chart.updateTree({
			initial: false,
			tree_position: 'inherit',
			transition_time: instant ? 0 : 450
		});
		void place(position, instant ? 0 : 450);
	}

	onMount(() => {
		let dead = false;
		(async () => {
			const f3 = await import('family-chart');
			await import('family-chart/styles/family-chart.css');
			if (dead || !el) return;
			chart = f3
				.createChart(el, toChartData(tree))
				.setTransitionTime(450)
				.setCardXSpacing(158)
				.setCardYSpacing(170)
				.setSingleParentEmptyCard(false)
				.setShowSiblingsOfMain(true);
			chart
				.setCardHtml()
				.setCardDim({ w: 138, h: 118 })
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- donnée family-chart
				.setCardInnerHtmlCreator((d: any) => cardHtml(d.data.id, !!d.data.main))
				// eslint-disable-next-line @typescript-eslint/no-explicit-any -- donnée family-chart
				.setOnCardClick((e: MouseEvent, d: any) => {
					const id = d.data.id as string;
					if ((e.target as HTMLElement).closest('.tc-plus')) onplus(id);
					else if (id === main) onopen(id);
					else onmain(id);
				});
			if (main) chart.updateMainId(main);
			chart.updateTree({ initial: true });
			chart.updateTree({
				initial: false,
				tree_position: 'main_to_middle',
				scale: SCALE,
				transition_time: 0
			});
			ready = true;
		})();
		return () => {
			dead = true;
			chart = null;
		};
	});

	// Arbre modifié (ajout, fiche modifiée…) : on redessine sans bouger la vue
	let lastTree: Tree | null = null;
	let lastMain = '';
	let fitNext = false;
	$effect(() => {
		const t = tree;
		const m = main;
		if (!ready) return;
		if (m !== lastMain) render(fitNext ? 'fit' : 'center');
		else if (t !== lastTree) render(fitNext ? 'fit' : 'none');
		fitNext = false;
		lastTree = t;
		lastMain = m;
	});

	/** Recentre sur la personne choisie, à une taille lisible. */
	export function center() {
		void place('center', 450);
	}

	/** Tout l'arbre : depuis l'ancêtre le plus ancien, ajusté à l'écran. */
	export function showAll() {
		const root = rootAncestor(tree, main);
		if (root === main) void place('fit', 450);
		else {
			fitNext = true;
			onmain(root);
		}
	}
</script>

<div class="tree-canvas f3" bind:this={el}></div>
