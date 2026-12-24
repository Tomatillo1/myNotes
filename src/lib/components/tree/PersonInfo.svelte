<script lang="ts">
	import { colorHex } from '$lib/folders';
	import { initials, lifespan, missingNote, relatives, type Tree } from '$lib/tree';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';

	/** Fiche d'une personne : portrait, titre, dates, famille, description, proches calculés. */
	type Props = {
		id: string | null;
		tree: Tree;
		onclose: () => void;
		/** Toucher un proche : l'arbre se recentre sur lui */
		ongo: (id: string) => void;
		onedit: (id: string) => void;
		onadd: (id: string) => void;
	};
	let { id, tree, onclose, ongo, onedit, onadd }: Props = $props();

	const p = $derived(id ? tree.people.find((x) => x.id === id) : undefined);
	const fam = $derived(p ? tree.families.find((f) => f.id === p.familyId) : undefined);
	const rel = $derived(p ? relatives(tree, p.id) : []);
	const note = $derived(p ? missingNote(rel) : null);
	const line = $derived(p ? [p.title, lifespan(p)].filter(Boolean) : []);
</script>

<Sheet open={!!p} label={p?.name ?? 'Fiche'} {onclose}>
	{#if p}
		<div class="pi-head" style:--fam={fam ? colorHex(fam.color) : 'var(--tree-none)'}>
			<span class="pi-av">
				{#if p.photo}<img src={p.photo} alt="" />{:else}{initials(p.name)}{/if}
			</span>
			<div class="pi-id">
				<h3 class="pi-name">{p.name}</h3>
				{#if line.length || fam}
					<p class="pi-line">
						{line.join(' · ')}{#if fam}{line.length ? ' · ' : ''}<b>{fam.name}</b>{/if}
					</p>
				{/if}
			</div>
		</div>
		{#if p.description}<p class="pi-desc">{p.description}</p>{/if}
		{#if rel.length}
			<dl class="pi-rel">
				{#each rel as g (g.key)}
					<dt>{g.label}</dt>
					<dd>
						{#each g.people as r, i (r.id)}{i ? ', ' : ''}<button
								type="button"
								class="link-btn"
								onclick={() => ongo(r.id)}>{r.name}</button
							>{/each}
					</dd>
				{/each}
			</dl>
		{:else}
			<p class="sheet-note">
				Aucun proche pour l’instant. Ajoute ses parents, son époux ou ses enfants.
			</p>
		{/if}
		{#if note && rel.length}<p class="pi-note">{note}</p>{/if}
		<div class="sheet-actions pi-actions">
			<button type="button" class="btn btn-secondary" onclick={() => onedit(p.id)}
				><Icon name="edit" />Modifier</button
			>
			<button type="button" class="btn btn-primary" onclick={() => onadd(p.id)}
				><Icon name="plus" />Ajouter un proche</button
			>
		</div>
	{/if}
</Sheet>
