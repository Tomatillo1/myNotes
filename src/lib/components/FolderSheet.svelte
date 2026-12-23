<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import {
		colorHex,
		COLOR_KEYS,
		FOLDER_ICONS,
		type FolderSummary,
		type TagSummary
	} from '$lib/folders';
	import { createFolder, createTag, updateFolder, type FolderDraft } from '$lib/folders-client';
	import { showToast } from '$lib/toast.svelte';
	import ColorPicker from './ColorPicker.svelte';
	import FolderVisual from './FolderVisual.svelte';
	import Icon from './Icon.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import Sheet from './Sheet.svelte';

	/** Créer ou modifier un dossier : image ou icône + couleur, nom, description, tags. */
	type Props = {
		open: boolean;
		folder?: FolderSummary | null;
		tags: TagSummary[];
		onclose: () => void;
		oncreated?: (f: FolderSummary) => void;
	};
	let { open, folder = null, tags, onclose, oncreated }: Props = $props();

	let name = $state('');
	let description = $state('');
	let icon = $state<string>('book');
	let color = $state<string>('bleu');
	let imageId = $state<string | null>(null);
	let imageUrl = $state<string | null>(null);
	let tagIds = $state<string[]>([]);
	let extraTags = $state<TagSummary[]>([]); // tags créés depuis cette feuille
	let uploading = $state(false);
	let busy = $state(false);
	let err = $state<string | null>(null);
	let newTagOpen = $state(false);
	let newTag = $state('');
	let newTagColor = $state('bleu');
	let tagErr = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		name = folder?.name ?? '';
		description = folder?.description ?? '';
		icon = folder?.icon ?? 'book';
		color = folder?.color ?? COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
		imageId = folder?.imageId ?? null;
		imageUrl = folder?.imageUrl ?? null;
		tagIds = [...(folder?.tagIds ?? [])];
		extraTags = [];
		err = tagErr = null;
		newTagOpen = false;
		newTag = '';
	});

	const allTags = $derived([...tags, ...extraTags.filter((t) => !tags.some((x) => x.id === t.id))]);

	function toggleTag(id: string) {
		tagIds = tagIds.includes(id) ? tagIds.filter((t) => t !== id) : [...tagIds, id];
	}

	async function addTag() {
		const n = newTag.trim();
		if (!n) return;
		tagErr = null;
		try {
			const t = await createTag(n, newTagColor);
			extraTags = [...extraTags, t];
			tagIds = [...tagIds, t.id];
			newTag = '';
			newTagOpen = false;
		} catch (x) {
			tagErr = (x as Error).message;
		}
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) {
			err = 'Donne un nom au dossier';
			return;
		}
		busy = true;
		err = null;
		try {
			const d: FolderDraft = { name: name.trim(), description, icon, color, imageId, tagIds };
			if (folder) {
				await updateFolder(folder.id, d);
				showToast({ title: 'Dossier modifié', sub: d.name });
			} else {
				const f = await createFolder(d);
				showToast({ title: 'Dossier créé', sub: d.name });
				// Ouverture du nouveau dossier : pas d'invalidateAll ici, il annulerait la navigation
				if (oncreated) {
					onclose();
					oncreated(f);
					return;
				}
			}
			await invalidateAll();
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label={folder ? 'Modifier le dossier' : 'Nouveau dossier'} {onclose}>
	<form class="folder-form" onsubmit={save} novalidate>
		<h3 class="sheet-title">{folder ? 'Modifier le dossier' : 'Nouveau dossier'}</h3>

		<div class="ff-visual">
			<FolderVisual folder={{ imageUrl, icon, color }} class="ff-preview" />
			<div class="ff-photo">
				{#if imageUrl}
					<button
						type="button"
						class="photo-btn"
						onclick={() => {
							imageId = null;
							imageUrl = null;
						}}><Icon name="trash" />Retirer l’image</button
					>
				{:else}
					<PhotoPicker
						kind="FOLDER"
						cameraLabel="Prendre une photo"
						galleryLabel="Choisir une image"
						bind:busy={uploading}
						onuploaded={(img) => {
							imageId = img.id;
							imageUrl = img.url;
						}}
					/>
				{/if}
			</div>
		</div>

		{#if !imageUrl}
			<div class="label-row">Ou une icône et une couleur</div>
			<div class="icon-grid" style:--fc={colorHex(color)}>
				{#each FOLDER_ICONS as i (i)}
					<button
						type="button"
						class:on={icon === i}
						aria-label="Icône {i}"
						aria-pressed={icon === i}
						onclick={() => (icon = i)}><Icon name="f-{i}" /></button
					>
				{/each}
			</div>
			<ColorPicker value={color} onchange={(c) => (color = c)} />
		{/if}

		<label class="label-row" for="ff-name">Nom</label>
		<input
			id="ff-name"
			class="text-input"
			bind:value={name}
			maxlength={60}
			placeholder="Ex. Les Rois maudits"
			aria-invalid={err ? 'true' : undefined}
		/>
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}

		<label class="label-row" for="ff-desc">Description <span>· facultatif</span></label>
		<textarea
			id="ff-desc"
			class="text-input"
			rows="3"
			maxlength={600}
			bind:value={description}
			placeholder="Ex. Maurice Druon, 7 tomes."
		></textarea>

		<div class="label-row">Tags <span>· facultatif</span></div>
		<div class="chip-wrap">
			{#each allTags as t (t.id)}
				<button
					type="button"
					class="chip"
					class:on={tagIds.includes(t.id)}
					aria-pressed={tagIds.includes(t.id)}
					onclick={() => toggleTag(t.id)}
					><i style:background={colorHex(t.color)}></i>{t.name}</button
				>
			{/each}
			{#if !newTagOpen}
				<button
					type="button"
					class="chip dashed"
					onclick={() => {
						newTagColor = COLOR_KEYS[allTags.length % COLOR_KEYS.length];
						newTagOpen = true;
					}}><Icon name="plus" />Nouveau tag</button
				>
			{/if}
		</div>
		{#if newTagOpen}
			<div class="inline-add">
				<input
					class="text-input"
					bind:value={newTag}
					maxlength={30}
					placeholder="Nom du tag"
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							addTag();
						}
					}}
				/>
				<button type="button" class="btn btn-secondary" onclick={addTag} disabled={!newTag.trim()}
					>Ajouter</button
				>
			</div>
			<ColorPicker value={newTagColor} onchange={(c) => (newTagColor = c)} />
			{#if tagErr}<p class="inline-error" role="alert">{tagErr}</p>{/if}
		{/if}

		<button class="btn btn-primary ff-submit" type="submit" disabled={busy || uploading}
			>{folder ? 'Enregistrer' : 'Créer le dossier'}</button
		>
	</form>
</Sheet>
