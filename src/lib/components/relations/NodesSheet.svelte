<script lang="ts">
	import { bubbleInitials, nodeColor, type Graph } from '$lib/relations';
	import Sheet from '../Sheet.svelte';

	/** Toutes les bulles, avec recherche : toucher une bulle la met au centre et ouvre sa fiche. */
	type Props = { open: boolean; graph: Graph; onclose: () => void; ongo: (id: string) => void };
	let { open, graph, onclose, ongo }: Props = $props();
	let q = $state('');
	const list = $derived.by(() => {
		const n = q.trim().toLocaleLowerCase('fr');
		return graph.nodes
			.filter((x) => !n || `${x.name} ${x.description}`.toLocaleLowerCase('fr').includes(n))
			.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	});
	const deg = (id: string) => graph.links.filter((l) => l.from === id || l.to === id).length;
	$effect(() => {
		if (!open) q = '';
	});
</script>

<Sheet {open} label="Bulles" {onclose}>
	<h3 class="sheet-title">{graph.nodes.length} bulle{graph.nodes.length > 1 ? 's' : ''}</h3>
	{#if graph.nodes.length > 6}
		<input
			class="text-input"
			placeholder="Chercher un nom"
			aria-label="Chercher une bulle"
			bind:value={q}
		/>
	{/if}
	<div class="pick-list">
		{#each list as n (n.id)}
			<button type="button" class="pick-row" onclick={() => ongo(n.id)}>
				<span class="pick-av rn-av" style:background={nodeColor(n)}>{bubbleInitials(n.name)}</span>
				<span class="pick-txt"
					><b>{n.name}</b><small>{deg(n.id)} lien{deg(n.id) > 1 ? 's' : ''}</small></span
				>
			</button>
		{:else}
			<p class="sheet-note">Aucun nom ne correspond.</p>
		{/each}
	</div>
</Sheet>
