<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createAutosave, readDraft } from '$lib/autosave.svelte';
	import { network } from '$lib/online.svelte';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { portal } from '$lib/portal';
	import { scanText, warmOcr, type Quad } from '$lib/ocr';
	import CropSheet from '$lib/components/CropSheet.svelte';
	import { toTerms } from '$lib/search';
	import { showToast } from '$lib/toast.svelte';
	import DocMenu from '$lib/components/DocMenu.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import TextEditor, { type EditorApi } from '$lib/components/TextEditor.svelte';
	import ZoomView from '$lib/components/ZoomView.svelte';
	import TreeDoc from '$lib/components/tree/TreeDoc.svelte';
	import RelDoc from '$lib/components/relations/RelDoc.svelte';
	import MapDoc from '$lib/components/map/MapDoc.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Le document est chargé une fois : ensuite c'est l'écran qui fait foi (enregistrement auto)
	// svelte-ignore state_referenced_locally
	const doc = data.doc;
	let title = $state(doc.title === 'Sans titre' ? '' : doc.title);
	let caption = $state(doc.caption);
	const save = createAutosave(doc.id);
	let menu = $state(false);
	let zoom = $state(false);
	let titleEl: HTMLTextAreaElement | undefined = $state();
	let capEl: HTMLTextAreaElement | undefined = $state();
	let scanInput: HTMLInputElement | undefined = $state();
	let scan = $state<{ p: number; step: string } | null>(null);
	/** Texte reconnu, à relire / corriger avant de l'ajouter. */
	let review = $state<{ text: string; photo: string } | null>(null);
	let reviewZoom = $state(false);
	let familiesOpen = $state(false);
	let typesOpen = $state(false);
	let pinsOpen = $state(false);
	let editorApi: EditorApi | null = null;
	/** Venu de la recherche : personne, bulle ou épingle à montrer (?voir=) */
	const start = page.url.searchParams.get('voir');

	/**
	 * Ouvert depuis la copie hors ligne : lecture seule, car le serveur a peut-être une version plus
	 * récente. Au retour du réseau on compare : identique, on déverrouille ; sinon on recharge.
	 */
	// svelte-ignore state_referenced_locally
	const path = `/dossiers/${data.folder.id}/${doc.id}`;
	let locked = $state(false);
	let comparing = false;
	$effect(() => {
		if (network.copies[path]) {
			locked = true;
			save.hold(true);
		}
		if (locked && network.online) void compare();
	});
	async function compare() {
		if (comparing) return;
		comparing = true;
		try {
			await invalidateAll();
			if (network.copies[path] || !network.online) return;
			if (data.doc.updatedAt !== doc.updatedAt) return location.reload();
			locked = false;
			save.hold(false);
		} finally {
			comparing = false;
		}
	}

	onMount(() => {
		save.start();
		// Brouillon gardé sur l'appareil (pas de réseau la dernière fois) : affiché et renvoyé
		const draft = readDraft(doc.id, doc.updatedAt);
		if (draft) {
			const { at: _at, ...p } = draft;
			void _at;
			if (p.title !== undefined) title = p.title;
			if (p.caption !== undefined) caption = p.caption;
			if (p.content !== undefined) editorApi?.setContent(p.content);
			save.change(p);
		}
		grow(titleEl);
		grow(capEl);
		if (page.url.searchParams.get('nouveau')) titleEl?.focus();
		// Venu de la recherche : le texte s'ouvre sur le mot trouvé
		const word = page.url.searchParams.get('mot');
		if (word) requestAnimationFrame(() => editorApi?.find(toTerms(word)));
		return () => save.destroy();
	});
	beforeNavigate(() => {
		save.flush();
	});

	function grow(t?: HTMLTextAreaElement) {
		if (!t) return;
		t.style.height = 'auto';
		t.style.height = `${t.scrollHeight}px`;
	}

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}

	// Photo prise : d'abord le cadrage, puis la lecture de la zone choisie
	let cropFile = $state<File | null>(null);
	function scanned(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		cropFile = file;
		warmOcr();
	}

	async function readCropped(quad: Quad) {
		const file = cropFile;
		if (!file) return;
		cropFile = null;
		scan = { p: 0, step: 'Préparation…' };
		try {
			const text = await scanText(file, (p, step) => (scan = { p, step }), quad);
			scan = null;
			if (!text.trim()) {
				showToast({
					tone: 'error',
					title: 'Aucun texte trouvé',
					sub: 'Essaie avec plus de lumière, bien à plat.'
				});
				return;
			}
			review = { text, photo: URL.createObjectURL(file) };
		} catch {
			scan = null;
			showToast({
				tone: 'error',
				title: 'Scan impossible',
				sub: navigator.onLine
					? 'Réessaie avec une autre photo.'
					: 'Le premier scan demande une connexion.'
			});
		}
	}

	function closeReview(add: boolean) {
		if (!review) return;
		if (add && review.text.trim()) {
			editorApi?.insertText(review.text.trim());
			showToast({ title: 'Texte ajouté' });
		}
		URL.revokeObjectURL(review.photo);
		review = null;
		reviewZoom = false;
	}

	const STATUS = {
		saved: 'Enregistré',
		saving: 'Enregistrement…',
		pending: 'Enregistrement…',
		offline: 'Hors ligne · gardé ici',
		error: 'Pas encore enregistré'
	} as const;
</script>

<svelte:head><title>{title || 'Sans titre'} · myNotes</title></svelte:head>

{#snippet docBar()}
	<header class="doc-bar">
		<a class="doc-back" href={resolve(`/dossiers/${data.folder.id}`)} onclick={back}
			><Icon name="back" /><span>{data.folder.name}</span></a
		>
		<span
			class="save-state"
			class:warn={save.state === 'offline' || save.state === 'error'}
			aria-live="polite"
			>{#if locked}Lecture seule{:else}{#if save.state === 'saved'}<Icon
						name="check"
					/>{/if}{STATUS[save.state]}{/if}</span
		>
		{#if doc.type === 'ARBRE'}
			<button type="button" class="pill-btn fam-btn" onclick={() => (familiesOpen = true)}
				><Icon name="palette" />Familles</button
			>
		{/if}
		{#if doc.type === 'RELATIONS'}
			<button type="button" class="pill-btn fam-btn" onclick={() => (typesOpen = true)}
				><Icon name="line-segments" />Types</button
			>
		{/if}
		{#if doc.type === 'CARTE'}
			<button type="button" class="pill-btn fam-btn" onclick={() => (pinsOpen = true)}
				><Icon name="list" />Liste</button
			>
		{/if}
		<button
			type="button"
			class="round-btn"
			aria-label="Menu du document"
			onclick={() => (menu = true)}><Icon name="dots" /></button
		>
	</header>
{/snippet}

{#snippet docTitle()}
	<textarea
		bind:this={titleEl}
		class="doc-title display"
		rows="1"
		maxlength="120"
		placeholder="Sans titre"
		aria-label="Titre du document"
		readonly={locked}
		bind:value={title}
		oninput={() => {
			grow(titleEl);
			save.change({ title });
		}}
		onkeydown={(e) => {
			if (e.key === 'Enter') {
				e.preventDefault();
				if (doc.type === 'TEXTE') editorApi?.focus();
				else capEl?.focus();
			}
		}}
	></textarea>
{/snippet}

<main
	class="content doc-page"
	class:is-text={doc.type === 'TEXTE'}
	class:is-tree={['ARBRE', 'RELATIONS', 'CARTE'].includes(doc.type)}
>
	{#if doc.type === 'TEXTE'}
		<TextEditor
			content={doc.content}
			{locked}
			onchange={(html) => {
				if (!locked) save.change({ content: html });
			}}
			onscan={() => scanInput?.click()}
			onready={(api) => (editorApi = api)}
			head={docBar}
			title={docTitle}
		/>
		<input
			class="scan-input"
			bind:this={scanInput}
			type="file"
			accept="image/*"
			capture="environment"
			hidden
			onchange={scanned}
		/>
	{:else if doc.type === 'ARBRE' && data.tree}
		{@render docBar()}
		{@render docTitle()}
		<TreeDoc {start} docId={doc.id} initial={data.tree} bind:familiesOpen />
	{:else if doc.type === 'RELATIONS' && data.graph}
		{@render docBar()}
		{@render docTitle()}
		<RelDoc {start} docId={doc.id} initial={data.graph} bind:typesOpen />
	{:else if doc.type === 'CARTE' && data.map}
		{@render docBar()}
		{@render docTitle()}
		<MapDoc
			{start}
			docId={doc.id}
			initial={data.map.pins}
			tiles={data.map.tiles}
			bind:listOpen={pinsOpen}
		/>
	{:else if doc.type === 'IMAGE'}
		{@render docBar()}
		{@render docTitle()}
		{#if doc.imageUrl}
			<button
				type="button"
				class="doc-photo"
				aria-label="Agrandir l’image"
				onclick={() => (zoom = true)}
			>
				<img src={doc.imageUrl} alt={title || 'Image'} />
				<span class="zoom-badge"><Icon name="arrows-out" /></span>
			</button>
		{/if}
		<label class="cap-label" for="doc-cap">Légende</label>
		<textarea
			id="doc-cap"
			bind:this={capEl}
			class="doc-caption"
			rows="2"
			maxlength="2000"
			placeholder="Ajoute une légende…"
			readonly={locked}
			bind:value={caption}
			oninput={() => {
				grow(capEl);
				save.change({ caption });
			}}
		></textarea>
		<p class="cap-hint">Touche l’image pour l’agrandir et zoomer</p>
	{/if}
</main>

{#if zoom && doc.imageUrl}
	<div use:portal>
		<ZoomView src={doc.imageUrl} alt={title || 'Image'} onclose={() => (zoom = false)} />
	</div>
{/if}

<CropSheet file={cropFile} onclose={() => (cropFile = null)} ondone={readCropped} />

<Sheet open={!!scan} label="Scan du texte" onclose={() => {}}>
	{#if scan}
		<h3 class="sheet-title">Scan du texte</h3>
		<p class="sheet-note"><span class="spinner"></span>{scan.step}</p>
		<div class="progress"><i style:width="{Math.round(scan.p * 100)}%"></i></div>
	{/if}
</Sheet>

<Sheet open={!!review} label="Texte scanné" locked onclose={() => closeReview(false)}>
	{#if review}
		<h3 class="sheet-title">Texte scanné</h3>
		<button
			type="button"
			class="scan-photo"
			aria-label="Agrandir la photo"
			onclick={() => (reviewZoom = true)}
		>
			<img src={review.photo} alt="Page scannée" />
			<span class="zoom-badge"><Icon name="arrows-out" /></span>
		</button>
		<p class="sheet-note">Relis et corrige si besoin, puis ajoute-le à ton texte.</p>
		<textarea class="text-input scan-text" aria-label="Texte reconnu" bind:value={review.text}
		></textarea>
		<div class="sheet-actions">
			<button type="button" class="btn btn-secondary" onclick={() => closeReview(false)}
				>Annuler</button
			>
			<button
				type="button"
				class="btn btn-primary"
				data-local
				disabled={!review.text.trim()}
				onclick={() => closeReview(true)}>Ajouter au texte</button
			>
		</div>
	{/if}
</Sheet>

{#if reviewZoom && review}
	<div use:portal>
		<ZoomView src={review.photo} alt="Page scannée" onclose={() => (reviewZoom = false)} />
	</div>
{/if}

<DocMenu
	doc={menu ? { id: doc.id, title: title || 'Sans titre', type: doc.type } : null}
	folderId={data.folder.id}
	folders={data.folders}
	onclose={() => (menu = false)}
	onrenamed={(t) => {
		title = t === 'Sans titre' ? '' : t;
		requestAnimationFrame(() => grow(titleEl));
	}}
	onpage
/>
