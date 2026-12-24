<script lang="ts">
	import { onMount } from 'svelte';
	import { colorHex } from '$lib/folders';
	import { treeApi } from '$lib/tree-client';
	import type { Tree } from '$lib/tree';
	import Icon from '../Icon.svelte';
	import AddRelSheet from './AddRelSheet.svelte';
	import FamiliesSheet from './FamiliesSheet.svelte';
	import PeopleSheet from './PeopleSheet.svelte';
	import PersonInfo from './PersonInfo.svelte';
	import PersonSheet, { type PersonTarget } from './PersonSheet.svelte';
	import TreeView from './TreeView.svelte';

	/** Document Arbre : dessin, légende des familles, fiches et formulaires. */
	type Props = { docId: string; initial: Tree; familiesOpen: boolean; start?: string | null };
	let { docId, initial, start = null, familiesOpen = $bindable(false) }: Props = $props();

	// Chargé une fois : ensuite c'est l'écran qui fait foi (chaque modification renvoie l'arbre)
	// svelte-ignore state_referenced_locally
	let tree = $state<Tree>(initial);
	// svelte-ignore state_referenced_locally
	const api = treeApi(docId);
	// svelte-ignore state_referenced_locally
	const KEY = `mynotes:arbre:${docId}`;
	let main = $state('');
	let info = $state<string | null>(null);
	let adding = $state<string | null>(null);
	let form = $state<PersonTarget | null>(null);
	let people = $state(false);
	let legendOpen = $state(true);
	let view: TreeView | undefined = $state();

	onMount(() => {
		const saved = localStorage.getItem(KEY);
		main = tree.people.some((p) => p.id === saved) ? saved! : (tree.people[0]?.id ?? '');
		if (tree.people.some((p) => p.id === start)) setMain(start!);
		legendOpen = localStorage.getItem('mynotes:legende') !== '0';
	});

	function setMain(id: string) {
		main = id;
		try {
			localStorage.setItem(KEY, id);
		} catch {
			/* stockage plein : sans importance */
		}
	}

	function done(t: Tree, focus: string | null) {
		tree = t;
		if (focus) setMain(focus);
		if (!t.people.some((p) => p.id === main)) setMain(t.people[0]?.id ?? '');
	}

	function toggleLegend() {
		legendOpen = !legendOpen;
		localStorage.setItem('mynotes:legende', legendOpen ? '1' : '0');
	}
</script>

{#if tree.people.length && main}
	<div class="tree-wrap">
		<TreeView
			bind:this={view}
			{tree}
			{main}
			onmain={setMain}
			onopen={(id) => (info = id)}
			onplus={(id) => (adding = id)}
		/>
		<div class="tree-tools">
			<button
				type="button"
				class="tree-tool"
				aria-label="Chercher une personne"
				onclick={() => (people = true)}><Icon name="search" /></button
			>
			<button
				type="button"
				class="tree-tool"
				aria-label="Voir tout l’arbre"
				onclick={() => view?.showAll()}><Icon name="arrows-out" /></button
			>
			<button type="button" class="tree-tool" aria-label="Recentrer" onclick={() => view?.center()}
				><Icon name="crosshair" /></button
			>
		</div>
		{#if tree.families.length}
			<div class="tree-legend" class:closed={!legendOpen}>
				<button type="button" class="tl-head" aria-expanded={legendOpen} onclick={toggleLegend}>
					Familles <Icon name="chev" />
				</button>
				{#if legendOpen}
					<div class="tl-items">
						{#each tree.families as f (f.id)}
							<span><i style:background={colorHex(f.color)}></i>{f.name}</span>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
		<p class="tree-hint">Touche une personne : au centre, puis sa fiche</p>
	</div>
{:else}
	<div class="tree-empty">
		<span class="te-ico"><Icon name="doc-arbre" /></span>
		<h2>L’arbre est vide</h2>
		<p>
			Commence par une personne, puis ajoute ses parents, son époux ou ses enfants avec le « + ».
		</p>
		<button type="button" class="btn btn-primary" onclick={() => (form = { mode: 'first' })}
			><Icon name="plus" />Ajouter la première personne</button
		>
	</div>
{/if}

<PersonInfo
	id={info}
	{tree}
	onclose={() => (info = null)}
	ongo={(id) => {
		info = null;
		setMain(id);
	}}
	onedit={(id) => {
		info = null;
		form = { mode: 'edit', id };
	}}
	onadd={(id) => {
		info = null;
		adding = id;
	}}
/>
<AddRelSheet
	id={adding}
	{tree}
	onclose={() => (adding = null)}
	onpick={(kind, gender) => {
		const of = adding!;
		adding = null;
		form = { mode: 'rel', kind, of, gender };
	}}
/>
<PersonSheet target={form} {tree} {api} onclose={() => (form = null)} ondone={done} />
<FamiliesSheet
	open={familiesOpen}
	{tree}
	{api}
	onclose={() => (familiesOpen = false)}
	ondone={(t) => done(t, null)}
/>
<PeopleSheet
	open={people}
	{tree}
	onclose={() => (people = false)}
	ongo={(id) => {
		people = false;
		setMain(id);
	}}
/>
