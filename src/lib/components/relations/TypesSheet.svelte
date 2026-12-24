<script lang="ts">
	import type { Graph } from '$lib/relations';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';
	import LineSample from './LineSample.svelte';

	/** Liste des types de lien du document : toucher un type pour le modifier, ou en créer un. */
	type Props = { open: boolean; graph: Graph; onclose: () => void; onedit: (id: string) => void };
	let { open, graph, onclose, onedit }: Props = $props();
	const count = (id: string) => graph.links.filter((l) => l.typeId === id).length;
</script>

<Sheet {open} label="Types de lien" {onclose}>
	<h3 class="sheet-title">Types de lien</h3>
	<p class="sheet-note">
		Chaque type a sa couleur, son trait et son sens. Ils apparaissent dans la légende.
	</p>
	<div class="tag-list">
		{#each graph.types as t (t.id)}
			<button type="button" class="tag-line type-line" onclick={() => onedit(t.id)}>
				<LineSample color={t.color} style={t.style} arrow={t.arrow} />
				<b>{t.name}</b>
				<small>{count(t.id)} lien{count(t.id) > 1 ? 's' : ''}</small>
				<Icon name="edit" />
			</button>
		{/each}
		<button type="button" class="tag-line add" onclick={() => onedit('new')}
			><Icon name="plus" />Nouveau type</button
		>
	</div>
</Sheet>
