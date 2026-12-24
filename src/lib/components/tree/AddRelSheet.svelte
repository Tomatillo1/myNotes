<script lang="ts">
	import type { RelKind, Tree } from '$lib/tree';
	import Sheet from '../Sheet.svelte';

	/** « + » : quel proche ajouter ? (le sexe est déjà choisi : un toucher de moins) */
	type Props = {
		id: string | null;
		tree: Tree;
		onclose: () => void;
		onpick: (kind: RelKind, gender: 'M' | 'F') => void;
	};
	let { id, tree, onclose, onpick }: Props = $props();
	const p = $derived(id ? tree.people.find((x) => x.id === id) : undefined);
	const full = $derived((p?.parents.length ?? 0) >= 2);
	const CHOICES: { kind: RelKind; gender: 'M' | 'F'; label: string }[] = [
		{ kind: 'parent', gender: 'M', label: 'Père' },
		{ kind: 'parent', gender: 'F', label: 'Mère' },
		{ kind: 'spouse', gender: 'M', label: 'Époux' },
		{ kind: 'spouse', gender: 'F', label: 'Épouse' },
		{ kind: 'child', gender: 'M', label: 'Fils' },
		{ kind: 'child', gender: 'F', label: 'Fille' }
	];
</script>

<Sheet open={!!p} label="Ajouter un proche" {onclose}>
	{#if p}
		<h3 class="sheet-title">Ajouter un proche à {p.name}</h3>
		<div class="rel-grid">
			{#each CHOICES as c (c.label)}
				<button
					type="button"
					class="rel-btn"
					disabled={c.kind === 'parent' && full}
					onclick={() => onpick(c.kind, c.gender)}>{c.label}</button
				>
			{/each}
		</div>
		{#if full}<p class="sheet-note">{p.name} a déjà ses deux parents.</p>{/if}
	{/if}
</Sheet>
