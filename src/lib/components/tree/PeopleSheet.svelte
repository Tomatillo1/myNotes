<script lang="ts">
	import { colorHex } from '$lib/folders';
	import { initials, lifespan, type Tree } from '$lib/tree';
	import Sheet from '../Sheet.svelte';

	/** Toutes les personnes de l'arbre, avec recherche : toucher une personne la met au centre. */
	type Props = { open: boolean; tree: Tree; onclose: () => void; ongo: (id: string) => void };
	let { open, tree, onclose, ongo }: Props = $props();
	let q = $state('');
	const list = $derived.by(() => {
		const n = q.trim().toLocaleLowerCase('fr');
		return tree.people
			.filter((p) => !n || `${p.name} ${p.title}`.toLocaleLowerCase('fr').includes(n))
			.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	});
	const famColor = (id: string | null) => {
		const f = tree.families.find((x) => x.id === id);
		return f ? colorHex(f.color) : 'var(--tree-none)';
	};
	$effect(() => {
		if (!open) q = '';
	});
</script>

<Sheet {open} label="Personnes" {onclose}>
	<h3 class="sheet-title">{tree.people.length} personne{tree.people.length > 1 ? 's' : ''}</h3>
	{#if tree.people.length > 6}
		<input
			class="text-input"
			placeholder="Chercher un nom"
			aria-label="Chercher une personne"
			bind:value={q}
		/>
	{/if}
	<div class="pick-list">
		{#each list as p (p.id)}
			<button type="button" class="pick-row" onclick={() => ongo(p.id)}>
				<span class="pick-av" style:--fam={famColor(p.familyId)}>{initials(p.name)}</span>
				<span class="pick-txt"><b>{p.name}</b><small>{p.title || lifespan(p)}</small></span>
			</button>
		{:else}
			<p class="sheet-note">Aucun nom ne correspond.</p>
		{/each}
	</div>
</Sheet>
