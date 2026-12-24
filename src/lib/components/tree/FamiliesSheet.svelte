<script lang="ts">
	import { colorHex, COLOR_KEYS } from '$lib/folders';
	import { plural } from '$lib/text';
	import { showToast } from '$lib/toast.svelte';
	import type { TreeApi } from '$lib/tree-client';
	import type { Tree, TreeFamily } from '$lib/tree';
	import ColorPicker from '../ColorPicker.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';

	/** Familles / dynasties de l'arbre : nom + couleur (bande des cartes et légende). */
	type Props = {
		open: boolean;
		tree: Tree;
		api: TreeApi;
		onclose: () => void;
		ondone: (t: Tree) => void;
	};
	let { open, tree, api, onclose, ondone }: Props = $props();

	let editing = $state<string | null>(null);
	let name = $state('');
	let color = $state('bleu');
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state<TreeFamily | null>(null);
	const count = (id: string) => tree.people.filter((p) => p.familyId === id).length;

	$effect(() => {
		if (!open) {
			editing = null;
			err = null;
		}
	});

	function edit(f: TreeFamily | null) {
		editing = f ? f.id : 'new';
		name = f?.name ?? '';
		color = f?.color ?? COLOR_KEYS[tree.families.length % COLOR_KEYS.length];
		err = null;
	}

	async function save() {
		if (!name.trim()) {
			err = 'Donne un nom à la famille';
			return;
		}
		busy = true;
		err = null;
		try {
			if (editing === 'new') ondone((await api.addFamily(name.trim(), color)).tree);
			else if (editing) ondone(await api.updateFamily(editing, { name: name.trim(), color }));
			editing = null;
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		const f = confirmDel;
		if (!f) return;
		busy = true;
		try {
			ondone(await api.removeFamily(f.id));
			showToast({ title: 'Famille supprimée', sub: f.name });
			confirmDel = null;
			editing = null;
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Familles" {onclose}>
	<h3 class="sheet-title">Familles</h3>
	<p class="sheet-note">
		Chaque famille a sa couleur : la bande en haut des cartes et la légende. Choisis la famille
		d’une personne dans sa fiche (Modifier).
	</p>
	<div class="tag-list">
		{#each tree.families as f (f.id)}
			{#if editing === f.id}
				{@render form()}
			{:else}
				<div class="tag-line">
					<button type="button" class="tag-main" onclick={() => edit(f)}>
						<i style:background={colorHex(f.color)}></i>
						<b>{f.name}</b>
						<small>{plural(count(f.id), 'personne')}</small>
					</button>
					<button
						type="button"
						class="tag-act"
						aria-label="Modifier la famille {f.name}"
						onclick={() => edit(f)}><Icon name="edit" /></button
					>
					<button
						type="button"
						class="tag-act danger"
						aria-label="Supprimer la famille {f.name}"
						onclick={() => (confirmDel = f)}><Icon name="trash" /></button
					>
				</div>
			{/if}
		{/each}
		{#if editing === 'new'}
			{@render form()}
		{:else}
			<button type="button" class="tag-line add" onclick={() => edit(null)}
				><Icon name="plus" />Nouvelle famille</button
			>
		{/if}
	</div>
</Sheet>

{#snippet form()}
	<div class="tag-edit">
		<input
			class="text-input"
			bind:value={name}
			maxlength={60}
			placeholder="Nom (ex. Capétiens)"
			aria-label="Nom de la famille"
		/>
		<ColorPicker value={color} onchange={(c) => (color = c)} />
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
		<div class="tag-edit-actions">
			<button type="button" class="btn btn-ghost" onclick={() => (editing = null)}>Annuler</button>
			<button type="button" class="btn btn-primary" disabled={busy} onclick={save}
				>{editing === 'new' ? 'Créer' : 'Enregistrer'}</button
			>
		</div>
	</div>
{/snippet}

<ConfirmSheet
	open={!!confirmDel}
	title="Supprimer la famille « {confirmDel?.name} » ?"
	text={confirmDel && count(confirmDel.id)
		? `${plural(count(confirmDel.id), 'personne')} n’auront plus de famille. Les personnes restent.`
		: 'Personne n’en fait partie.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = null)}
/>
