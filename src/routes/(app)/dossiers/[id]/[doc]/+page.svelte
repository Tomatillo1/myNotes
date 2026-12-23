<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createAutosave, readDraft } from '$lib/autosave.svelte';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { portal } from '$lib/portal';
	import { scanText } from '$lib/ocr';
	import { showToast } from '$lib/toast.svelte';
	import DocMenu from '$lib/components/DocMenu.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import TextEditor, { type EditorApi } from '$lib/components/TextEditor.svelte';
	import ZoomView from '$lib/components/ZoomView.svelte';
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
	let editorApi: EditorApi | null = null;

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

	async function scanned(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		scan = { p: 0, step: 'Préparation…' };
		try {
			const text = await scanText(file, (p, step) => (scan = { p, step }));
			scan = null;
			if (!text.trim()) {
				showToast({
					tone: 'error',
					title: 'Aucun texte trouvé',
					sub: 'Essaie avec plus de lumière, bien à plat.'
				});
				return;
			}
			editorApi?.insertText(text);
			showToast({
				title: 'Texte ajouté',
				sub: 'Relis-le : la lecture n’est pas toujours parfaite.'
			});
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

	const STATUS = {
		saved: 'Enregistré',
		saving: 'Enregistrement…',
		pending: 'Enregistrement…',
		offline: 'Hors ligne · gardé ici',
		error: 'Pas encore enregistré'
	} as const;
</script>

<svelte:head><title>{title || 'Sans titre'} · myNotes</title></svelte:head>

<main class="content doc-page" class:is-text={doc.type === 'TEXTE'}>
	<header class="doc-bar">
		<a class="doc-back" href={resolve(`/dossiers/${data.folder.id}`)} onclick={back}
			><Icon name="back" /><span>{data.folder.name}</span></a
		>
		<span
			class="save-state"
			class:warn={save.state === 'offline' || save.state === 'error'}
			aria-live="polite"
			>{#if save.state === 'saved'}<Icon name="check" />{/if}{STATUS[save.state]}</span
		>
		<button
			type="button"
			class="round-btn"
			aria-label="Menu du document"
			onclick={() => (menu = true)}><Icon name="dots" /></button
		>
	</header>

	<textarea
		bind:this={titleEl}
		class="doc-title display"
		rows="1"
		maxlength="120"
		placeholder="Sans titre"
		aria-label="Titre du document"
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

	{#if doc.type === 'TEXTE'}
		<TextEditor
			content={doc.content}
			onchange={(html) => save.change({ content: html })}
			onscan={() => scanInput?.click()}
			onready={(api) => (editorApi = api)}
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
	{:else if doc.type === 'IMAGE'}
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

<Sheet open={!!scan} label="Scan du texte" onclose={() => {}}>
	{#if scan}
		<h3 class="sheet-title">Scan du texte</h3>
		<p class="sheet-note"><span class="spinner"></span>{scan.step}</p>
		<div class="progress"><i style:width="{Math.round(scan.p * 100)}%"></i></div>
	{/if}
</Sheet>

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
