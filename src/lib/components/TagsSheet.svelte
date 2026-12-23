<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { colorHex, COLOR_KEYS, type TagSummary } from '$lib/folders';
	import { createTag, deleteTag, updateTag } from '$lib/folders-client';
	import { plural } from '$lib/text';
	import { showToast } from '$lib/toast.svelte';
	import ColorPicker from './ColorPicker.svelte';
	import ConfirmSheet from './ConfirmSheet.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Mes tags : créer, renommer, changer la couleur, supprimer. */
	type Props = { open: boolean; tags: TagSummary[]; onclose: () => void };
	let { open, tags, onclose }: Props = $props();

	/** Tag en cours de modification ('new' = création). */
	let editing = $state<string | null>(null);
	let name = $state('');
	let color = $state('bleu');
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state<TagSummary | null>(null);

	$effect(() => {
		if (!open) {
			editing = null;
			err = null;
		}
	});

	function edit(t: TagSummary | null) {
		editing = t ? t.id : 'new';
		name = t?.name ?? '';
		color = t?.color ?? COLOR_KEYS[tags.length % COLOR_KEYS.length];
		err = null;
	}

	async function save() {
		if (!name.trim()) {
			err = 'Donne un nom au tag';
			return;
		}
		busy = true;
		err = null;
		try {
			if (editing === 'new') await createTag(name.trim(), color);
			else if (editing) await updateTag(editing, name.trim(), color);
			await invalidateAll();
			editing = null;
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		const t = confirmDel;
		if (!t) return;
		busy = true;
		try {
			await deleteTag(t.id);
			await invalidateAll();
			showToast({ title: 'Tag supprimé', sub: t.name });
			confirmDel = null;
			editing = null;
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Mes tags" {onclose}>
	<h3 class="sheet-title">Mes tags</h3>
	<p class="sheet-note">
		Les tags servent à filtrer tes dossiers sur l’accueil. Touche un tag pour le renommer ou changer
		sa couleur.
	</p>
	<div class="tag-list">
		{#each tags as t (t.id)}
			{#if editing === t.id}
				{@render form()}
			{:else}
				<div class="tag-line">
					<button type="button" class="tag-main" onclick={() => edit(t)}>
						<i style:background={colorHex(t.color)}></i>
						<b>{t.name}</b>
						<small>{plural(t.folders, 'dossier')}</small>
					</button>
					<button
						type="button"
						class="tag-act"
						aria-label="Modifier le tag {t.name}"
						onclick={() => edit(t)}><Icon name="edit" /></button
					>
					<button
						type="button"
						class="tag-act danger"
						aria-label="Supprimer le tag {t.name}"
						onclick={() => (confirmDel = t)}><Icon name="trash" /></button
					>
				</div>
			{/if}
		{/each}
		{#if editing === 'new'}
			{@render form()}
		{:else}
			<button type="button" class="tag-line add" onclick={() => edit(null)}
				><Icon name="plus" />Nouveau tag</button
			>
		{/if}
	</div>
</Sheet>

{#snippet form()}
	<div class="tag-edit">
		<input
			class="text-input"
			bind:value={name}
			maxlength={30}
			placeholder="Nom du tag (ex. Moyen Âge)"
			aria-label="Nom du tag"
		/>
		<ColorPicker value={color} onchange={(c) => (color = c)} />
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
		<div class="tag-edit-actions">
			{#if editing !== 'new'}
				<button
					type="button"
					class="btn-text danger"
					onclick={() => (confirmDel = tags.find((x) => x.id === editing) ?? null)}
					>Supprimer</button
				>
			{/if}
			<button type="button" class="btn btn-ghost" onclick={() => (editing = null)}>Annuler</button>
			<button type="button" class="btn btn-primary" disabled={busy} onclick={save}
				>{editing === 'new' ? 'Créer' : 'Enregistrer'}</button
			>
		</div>
	</div>
{/snippet}

<ConfirmSheet
	open={!!confirmDel}
	title="Supprimer le tag « {confirmDel?.name} » ?"
	text={confirmDel?.folders
		? `Il sera retiré de ${plural(confirmDel.folders, 'dossier')}. Les dossiers restent.`
		: 'Aucun dossier ne l’utilise.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = null)}
/>
