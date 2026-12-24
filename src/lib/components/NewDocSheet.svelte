<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { DOC_ORDER, DOC_TYPES, type DocType } from '$lib/documents';
	import {
		createImageDoc,
		createTextDoc,
		createTreeDoc,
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
		start?: 'texte' | 'image' | 'import' | 'arbre' | 'relations' | 'carte' | null;
	};
	let { open, folderId, onclose, start = null }: Props = $props();

	let mode = $state<'types' | 'image' | 'review' | null>(null);
	let busy = $state<string | null>(null);
	let result = $state<ImportResult | null>(null);
	let cam: HTMLInputElement | undefined = $state();
	let gal: HTMLInputElement | undefined = $state();
	let imp: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (!open) return;
		if (start === 'texte') newText();
		else if (start === 'arbre') newTree();
		else if (start === 'relations') newTree('RELATIONS');
		else if (start === 'carte') newTree('CARTE');
		else mode = start === 'image' ? 'image' : start === 'import' ? null : 'types';
	});
	$effect(() => {
		if (open && start === 'import') queueMicrotask(() => imp?.click());
	});

	function close() {
		if (busy) return;
		clearPending();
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

	async function newTree(type: 'ARBRE' | 'RELATIONS' | 'CARTE' = 'ARBRE') {
		busy = 'Création…';
		try {
			const d = await createTreeDoc(folderId, type);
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
		else if (t === 'ARBRE') newTree();
		else if (t === 'RELATIONS') newTree('RELATIONS');
		else if (t === 'CARTE') newTree('CARTE');
		else if (t === 'IMAGE') mode = 'image';
	}

	type Pending = { file: File; url: string; title: string; caption: string };
	/** Photos choisies, à nommer / légender avant l'ajout (champs facultatifs). */
	let pending = $state<Pending[]>([]);

	function photos(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])].slice(0, 30);
		input.value = '';
		if (!files.length) return;
		pending = [
			...pending,
			...files.map((file) => ({ file, url: URL.createObjectURL(file), title: '', caption: '' }))
		];
		mode = 'review';
	}

	function dropPending(i: number) {
		URL.revokeObjectURL(pending[i].url);
		pending = pending.filter((_, k) => k !== i);
		if (!pending.length) mode = 'image';
	}

	function clearPending() {
		for (const p of pending) URL.revokeObjectURL(p.url);
		pending = [];
	}

	async function addPhotos() {
		const list = pending;
		let made = 0;
		let failed = 0;
		for (const [i, p] of list.entries()) {
			busy = list.length > 1 ? `Envoi des photos… ${i + 1} / ${list.length}` : 'Envoi de la photo…';
			let img: HTMLImageElement | null = null;
			try {
				img = await loadImage(p.file);
				const up = await uploadPhoto(await downscale(img, 2000), 'DOCUMENT');
				await createImageDoc(folderId, up.id, { title: p.title, caption: p.caption });
				made++;
			} catch {
				failed++;
			} finally {
				releaseImage(img);
			}
		}
		busy = null;
		clearPending();
		mode = null;
		onclose();
		await invalidateAll();
		if (made) showToast({ title: `${plural(made, 'image')} ajoutée${made > 1 ? 's' : ''}` });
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

<Sheet open={mode === 'review'} label="Nouvelles images" locked onclose={close}>
	<h3 class="sheet-title">
		{pending.length > 1 ? `${pending.length} nouvelles images` : 'Nouvelle image'}
	</h3>
	<div class="pending-list">
		{#each pending as p, i (p.url)}
			<div class="pending">
				<div class="pending-photo">
					<img src={p.url} alt="Photo {i + 1}" />
					<button
						type="button"
						class="pending-x"
						aria-label="Retirer cette photo"
						disabled={!!busy}
						onclick={() => dropPending(i)}><Icon name="x" /></button
					>
				</div>
				<input
					class="text-input"
					maxlength="120"
					placeholder="Titre (facultatif)"
					aria-label="Titre de la photo {i + 1}"
					bind:value={p.title}
				/>
				<textarea
					class="text-input pending-cap"
					rows="2"
					maxlength="2000"
					placeholder="Légende (facultatif)"
					aria-label="Légende de la photo {i + 1}"
					bind:value={p.caption}
				></textarea>
			</div>
		{/each}
	</div>
	<button type="button" class="link-btn more-photos" disabled={!!busy} onclick={() => gal?.click()}
		><Icon name="plus" />Ajouter d’autres photos</button
	>
	{#if busy}<p class="sheet-note"><span class="spinner"></span>{busy}</p>{/if}
	<button type="button" class="btn btn-primary ff-submit" disabled={!!busy} onclick={addPhotos}>
		{pending.length > 1 ? `Ajouter les ${pending.length} images` : 'Ajouter l’image'}
	</button>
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
