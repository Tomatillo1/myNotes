<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { DOC_ORDER, DOC_TYPES, type DocType } from '$lib/documents';
	import {
		createImageDoc,
		createTextDoc,
		importFiles,
		type ImportResult
	} from '$lib/documents-client';
	import { downscale, loadImage, releaseImage, uploadPhoto } from '$lib/photo';
	import { showToast } from '$lib/toast.svelte';
	import { plural } from '$lib/text';
	import DocIcon from './DocIcon.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/**
	 * « Nouveau document » : Texte (ouvre l'éditeur), Image (appareil photo ou galerie,
	 * plusieurs photos = plusieurs documents), Import de fichiers (Word, .txt, .md).
	 * Arbre / Relations / Carte : affichés, disponibles aux étapes suivantes.
	 * `start` permet d'ouvrir directement un choix (boutons de la page vide).
	 */
	type Props = {
		open: boolean;
		folderId: string;
		onclose: () => void;
		start?: 'texte' | 'image' | 'import' | null;
	};
	let { open, folderId, onclose, start = null }: Props = $props();

	let mode = $state<'types' | 'image' | null>(null);
	let busy = $state<string | null>(null);
	let result = $state<ImportResult | null>(null);
	let cam: HTMLInputElement | undefined = $state();
	let gal: HTMLInputElement | undefined = $state();
	let imp: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (!open) return;
		if (start === 'texte') newText();
		else mode = start === 'image' ? 'image' : start === 'import' ? null : 'types';
	});
	$effect(() => {
		if (open && start === 'import') queueMicrotask(() => imp?.click());
	});

	function close() {
		if (busy) return;
		mode = null;
		onclose();
	}

	async function newText() {
		busy = 'Création…';
		try {
			const d = await createTextDoc(folderId);
			busy = null;
			mode = null;
			onclose();
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + paramètre
			await goto(resolve(`/dossiers/${folderId}/${d.id}`) + '?nouveau=1');
		} catch (x) {
			busy = null;
			showToast({ tone: 'error', title: (x as Error).message });
		}
	}

	function choose(t: DocType) {
		if (t === 'TEXTE') newText();
		else if (t === 'IMAGE') mode = 'image';
	}

	async function photos(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])].slice(0, 30);
		input.value = '';
		if (!files.length) return;
		const made: string[] = [];
		let failed = 0;
		for (const [i, f] of files.entries()) {
			busy =
				files.length > 1 ? `Envoi des photos… ${i + 1} / ${files.length}` : 'Envoi de la photo…';
			let img: HTMLImageElement | null = null;
			try {
				img = await loadImage(f);
				const up = await uploadPhoto(await downscale(img, 2000), 'DOCUMENT');
				made.push((await createImageDoc(folderId, up.id)).id);
			} catch {
				failed++;
			} finally {
				releaseImage(img);
			}
		}
		busy = null;
		mode = null;
		onclose();
		if (made.length === 1 && !failed) {
			await goto(resolve(`/dossiers/${folderId}/${made[0]}`));
			return;
		}
		await invalidateAll();
		if (made.length)
			showToast({ title: `${plural(made.length, 'image')} ajoutée${made.length > 1 ? 's' : ''}` });
		if (failed)
			showToast({
				tone: 'error',
				title: `${plural(failed, 'photo')} illisible${failed > 1 ? 's' : ''}`,
				sub: 'Essaie une autre image (JPEG, PNG ou HEIC).'
			});
	}

	async function imported(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) {
			if (start === 'import') close();
			return;
		}
		busy = 'Import…';
		try {
			result = await importFiles(folderId, files);
			await invalidateAll();
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = null;
			mode = null;
			onclose();
		}
	}
</script>

<Sheet open={mode === 'types'} label="Nouveau document" onclose={close}>
	<h3 class="sheet-title">Nouveau document</h3>
	<div class="type-list">
		{#each DOC_ORDER as t (t)}
			{@const d = DOC_TYPES[t]}
			{@const later = 'step' in d}
			<button type="button" class="type-item" disabled={later || !!busy} onclick={() => choose(t)}>
				<DocIcon type={t} size={40} />
				<span class="ti-text"><b>{d.label}</b><small>{d.hint}</small></span>
				{#if later}<span class="ti-soon">Bientôt</span>{/if}
			</button>
		{/each}
	</div>
	<button type="button" class="import-btn" disabled={!!busy} onclick={() => imp?.click()}>
		<Icon name="upload" />Importer un fichier (Word, texte)
	</button>
	<p class="import-hint">.docx, .txt, .md</p>
	{#if busy}<p class="sheet-note"><span class="spinner"></span>{busy}</p>{/if}
</Sheet>

<Sheet open={mode === 'image'} label="Nouvelle image" onclose={close}>
	<h3 class="sheet-title">Nouvelle image</h3>
	<p class="sheet-note">Plusieurs photos choisies = plusieurs documents.</p>
	<div class="photo-btns">
		<button type="button" class="photo-btn" disabled={!!busy} onclick={() => cam?.click()}
			><Icon name="camera" />Prendre une photo</button
		>
		<button type="button" class="photo-btn" disabled={!!busy} onclick={() => gal?.click()}
			><Icon name="image" />Galerie</button
		>
	</div>
	{#if busy}<p class="sheet-note"><span class="spinner"></span>{busy}</p>{/if}
</Sheet>

<Sheet open={!!result} label="Import terminé" onclose={() => (result = null)}>
	{#if result}
		<h3 class="sheet-title">
			{result.created.length
				? `${plural(result.created.length, 'document')} importé${result.created.length > 1 ? 's' : ''}`
				: 'Rien n’a été importé'}
		</h3>
		{#if result.created.length}
			<p class="import-msg">
				La mise en forme (titres, gras, listes…) est conservée ; les images ne sont pas importées.
			</p>
		{/if}
		{#each result.refused as r (r)}
			<p class="inline-error">{r}</p>
		{/each}
		<button type="button" class="btn btn-primary ff-submit" onclick={() => (result = null)}
			>OK</button
		>
	{/if}
</Sheet>

<input
	bind:this={cam}
	type="file"
	accept="image/*"
	capture="environment"
	hidden
	onchange={photos}
/>
<input
	class="gallery-input"
	bind:this={gal}
	type="file"
	accept="image/*"
	multiple
	hidden
	onchange={photos}
/>
<input
	class="import-input"
	bind:this={imp}
	type="file"
	accept=".docx,.txt,.md,.markdown,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	multiple
	hidden
	onchange={imported}
/>
