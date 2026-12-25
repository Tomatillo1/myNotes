<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { relApi } from '$lib/relations-client';
	import type { Graph } from '$lib/relations';
	import { network } from '$lib/online.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from '../Icon.svelte';
	import LineSample from './LineSample.svelte';
	import LinkSheet, { type LinkTarget } from './LinkSheet.svelte';
	import NodeInfo from './NodeInfo.svelte';
	import NodeSheet from './NodeSheet.svelte';
	import NodesSheet from './NodesSheet.svelte';
	import RelView from './RelView.svelte';
	import TypeSheet from './TypeSheet.svelte';
	import TypesSheet from './TypesSheet.svelte';

	/** Document Relations : dessin, légende des types, fiches et formulaires. */
	type Props = { docId: string; initial: Graph; typesOpen: boolean; start?: string | null };
	let { docId, initial, start = null, typesOpen = $bindable(false) }: Props = $props();

	// Chargé une fois : ensuite c'est l'écran qui fait foi (chaque modification renvoie le dessin)
	// svelte-ignore state_referenced_locally
	let graph = $state<Graph>(initial);
	// svelte-ignore state_referenced_locally
	const api = relApi(docId);
	// svelte-ignore state_referenced_locally
	let info = $state<string | null>(initial.nodes.some((n) => n.id === start) ? start : null);
	let nodeForm = $state<string | null>(null);
	let linkForm = $state<LinkTarget | null>(null);
	let typeForm = $state<string | null>(null);
	let newType = $state<string | null>(null);
	let list = $state(false);
	let legendOpen = $state(true);
	let view: RelView | undefined = $state();

	onMount(() => {
		legendOpen = localStorage.getItem('mynotes:legende') !== '0';
	});

	function done(g: Graph, focus: string | null = null) {
		const old = new Set(graph.nodes.map((n) => n.id));
		graph = g;
		// Nouvelle bulle (ajoutée seule ou en reliant) : on s'assure qu'elle se voit
		const added = focus ?? g.nodes.find((n) => !old.has(n.id))?.id;
		if (!added) return;
		const l = g.links.find((x) => x.from === added || x.to === added);
		const partner = l ? (l.from === added ? l.to : l.from) : undefined;
		void tick().then(() => view?.ensureVisible(added, partner));
	}

	async function moved(moves: { id: string; x: number; y: number }[]) {
		if (!network.online) {
			graph = { ...graph, nodes: graph.nodes.map((n) => ({ ...n })) }; // la bulle revient à sa place
			showToast({
				title: 'Pas de connexion',
				sub: 'Cette action a besoin d’internet',
				tone: 'offline'
			});
			return;
		}
		const at = new Map(moves.map((m) => [m.id, m]));
		graph = {
			...graph,
			nodes: graph.nodes.map((n) =>
				at.has(n.id) ? { ...n, x: at.get(n.id)!.x, y: at.get(n.id)!.y } : n
			)
		};
		try {
			await api.move(moves);
		} catch (x) {
			showToast({ tone: 'error', title: 'Position non enregistrée', sub: (x as Error).message });
		}
	}

	async function arrange() {
		if (!view || graph.nodes.length < 2) return;
		const moves = await view.arrange();
		await moved(moves);
		await tick();
		view.fit();
		showToast({ title: 'Bulles rangées' });
	}

	function toggleLegend() {
		legendOpen = !legendOpen;
		localStorage.setItem('mynotes:legende', legendOpen ? '1' : '0');
	}
</script>

{#if graph.nodes.length}
	<div class="tree-wrap rel-wrap">
		<RelView
			{start}
			bind:this={view}
			{graph}
			selected={info}
			onopen={(id) => (info = id)}
			onmoved={moved}
		/>
		<div class="tree-tools">
			<button
				type="button"
				class="tree-tool"
				aria-label="Nouvelle bulle"
				onclick={() => (nodeForm = 'new')}><Icon name="plus" /></button
			>
			<button
				type="button"
				class="tree-tool"
				aria-label="Chercher une bulle"
				onclick={() => (list = true)}><Icon name="search" /></button
			>
			<button type="button" class="tree-tool" aria-label="Voir tout" onclick={() => view?.fit()}
				><Icon name="arrows-out" /></button
			>
			<button type="button" class="tree-tool" aria-label="Ranger les bulles" onclick={arrange}
				><Icon name="shuffle" /></button
			>
		</div>
		{#if graph.types.length}
			<div class="tree-legend" class:closed={!legendOpen}>
				<button type="button" class="tl-head" aria-expanded={legendOpen} onclick={toggleLegend}>
					Légende <Icon name="chev" />
				</button>
				{#if legendOpen}
					<div class="tl-items">
						{#each graph.types as t (t.id)}
							<span
								><LineSample
									color={t.color}
									style={t.style}
									arrow={t.arrow}
									width={30}
								/>{t.name}</span
							>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
		<p class="tree-hint">Glisse une bulle pour la déplacer, touche-la pour sa fiche</p>
	</div>
{:else}
	<div class="tree-empty">
		<span class="te-ico rel-ico"><Icon name="doc-relations" /></span>
		<h2>Aucune bulle</h2>
		<p>
			Ajoute une personne, un groupe ou une institution, puis relie les bulles entre elles (alliés,
			ennemis…).
		</p>
		<button type="button" class="btn btn-primary" onclick={() => (nodeForm = 'new')}
			><Icon name="plus" />Ajouter la première bulle</button
		>
	</div>
{/if}

<NodeInfo
	id={info}
	{graph}
	onclose={() => (info = null)}
	ongo={(id) => {
		info = id;
		view?.center(id);
	}}
	onedit={(id) => {
		info = null;
		nodeForm = id;
	}}
	onlink={(id) => {
		info = null;
		linkForm = { mode: 'add', from: id };
	}}
	oneditlink={(id) => {
		info = null;
		linkForm = { mode: 'edit', id };
	}}
/>
<NodeSheet target={nodeForm} {graph} {api} onclose={() => (nodeForm = null)} ondone={done} />
<LinkSheet
	target={linkForm}
	{graph}
	{api}
	{newType}
	onclose={() => ((linkForm = null), (newType = null))}
	ondone={(g) => done(g)}
	onnewtype={() => (typeForm = 'new')}
/>
<TypesSheet
	open={typesOpen && !typeForm}
	{graph}
	onclose={() => (typesOpen = false)}
	onedit={(id) => (typeForm = id)}
/>
<TypeSheet
	target={typeForm}
	{graph}
	{api}
	onclose={() => (typeForm = null)}
	ondone={(g, id) => {
		done(g);
		if (id && linkForm) newType = id;
	}}
/>
<NodesSheet
	open={list}
	{graph}
	onclose={() => (list = false)}
	ongo={(id) => {
		list = false;
		view?.center(id);
		info = id;
	}}
/>
