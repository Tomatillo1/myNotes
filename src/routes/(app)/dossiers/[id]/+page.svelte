<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ago, DOC_SORTS, DOC_TYPES, type DocSort, type DocSummary } from '$lib/documents';
	import { longpress } from '$lib/longpress';
	import DocIcon from '$lib/components/DocIcon.svelte';
	import DocMenu from '$lib/components/DocMenu.svelte';
	import NewDocSheet from '$lib/components/NewDocSheet.svelte';
	import { colorHex, VIEW_COOKIE, type FolderSummary, type ViewMode } from '$lib/folders';
	import { rememberView } from '$lib/folders-client';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { plural } from '$lib/text';
	import FolderMenu from '$lib/components/FolderMenu.svelte';
	import FolderSheet from '$lib/components/FolderSheet.svelte';
	import FolderVisual from '$lib/components/FolderVisual.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const f = $derived(data.folder);
	const folderTags = $derived(data.tags.filter((t) => f.tagIds.includes(t.id)));

	let view = $derived<ViewMode>(data.view);
	let menu = $state<FolderSummary | null>(null);
	let editing = $state<FolderSummary | null>(null);
	let more = $state(false);
	let docMenu = $state<DocSummary | null>(null);
	// Page vide : un bouton par type déjà disponible
	const EMPTY_TYPES = [
		{ start: 'texte', type: 'TEXTE', label: 'Texte' },
		{ start: 'image', type: 'IMAGE', label: 'Image' },
		{ start: 'arbre', type: 'ARBRE', label: 'Arbre' },
		{ start: 'relations', type: 'RELATIONS', label: 'Relations' },
		{ start: 'carte', type: 'CARTE', label: 'Carte' }
	] as const;
	let newDoc = $state<{
		start: 'texte' | 'image' | 'import' | 'arbre' | 'relations' | 'carte' | null;
	} | null>(null);
	const docs = $derived(data.documents);
	const NEXT_SORT: Record<DocSort, DocSort> = { recents: 'az', az: 'type', type: 'recents' };

	function sortBy(s: DocSort) {
		const base = resolve(`/dossiers/${f.id}`);
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + paramètre
		goto(s === 'recents' ? base : `${base}?tri=${s}`, {
			replaceState: true,
			noScroll: true,
			keepFocus: true
		});
	}
	const sub = (d: DocSummary) => d.excerpt || DOC_TYPES[d.type].label;
	let descEl: HTMLParagraphElement | undefined = $state();
	let clamped = $state(false);

	// « Lire la suite » seulement si la description dépasse 3 lignes
	$effect(() => {
		void f.description;
		if (descEl) clamped = descEl.scrollHeight > descEl.clientHeight + 2;
	});

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}

	function setView(v: ViewMode) {
		view = v;
		rememberView(VIEW_COOKIE.dossier, v);
	}
</script>

<svelte:head><title>{f.name} · myNotes</title></svelte:head>

<main class="content folder-page">
	<div class="folder-banner">
		<FolderVisual folder={f} class="banner" />
		<div class="banner-bar">
			<a class="round-btn on-img" href={resolve('/')} aria-label="Retour" onclick={back}
				><Icon name="back" /></a
			>
			<button
				class="round-btn on-img"
				type="button"
				aria-label="Menu du dossier"
				onclick={() => (menu = f)}><Icon name="dots" /></button
			>
		</div>
	</div>

	<div class="folder-body">
		<h1 class="display folder-title">{f.name}</h1>
		{#if f.description}
			<p class="folder-desc" class:open={more} bind:this={descEl}>{f.description}</p>
			{#if clamped && !more}
				<button type="button" class="link-btn" onclick={() => (more = true)}>Lire la suite</button>
			{/if}
		{/if}
		{#if folderTags.length}
			<div class="chip-wrap folder-tags">
				{#each folderTags as t (t.id)}
					<!-- Toucher un tag : retour à l'accueil filtré sur ce tag -->
					<!-- eslint-disable svelte/no-navigation-without-resolve -- chemin résolu + paramètre -->
					<a class="chip" href={resolve('/') + `?tags=${t.id}`}
						><i style:background={colorHex(t.color)}></i>{t.name}</a
					>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/each}
			</div>
		{/if}

		<div class="list-bar">
			<span
				>{plural(docs.length, 'document')}{#if docs.length > 1}&nbsp;· <button
						type="button"
						class="sort-btn"
						onclick={() => sortBy(NEXT_SORT[data.sort])}
						aria-label="Changer le tri (actuel : {DOC_SORTS[data.sort]})"
						>{DOC_SORTS[data.sort]}<Icon name="sort" /></button
					>{/if}</span
			>
			<ViewToggle value={view} onchange={setView} />
		</div>

		{#if docs.length === 0}
			<div class="doc-empty">
				<h2>Ajoute ton premier document</h2>
				<div class="doc-empty-btns">
					{#each EMPTY_TYPES as t (t.start)}
						<button type="button" class="doc-type-btn" onclick={() => (newDoc = { start: t.start })}
							><span class="dt" style:background={DOC_TYPES[t.type].color}
								><Icon name={DOC_TYPES[t.type].icon} /></span
							>{t.label}</button
						>
					{/each}
				</div>
				<button type="button" class="link-btn" onclick={() => (newDoc = { start: 'import' })}
					><Icon name="upload" />Importer un fichier (Word, texte)</button
				>
			</div>
		{:else if view === 'galerie'}
			<div class="doc-grid">
				{#each docs as d (d.id)}
					<a
						class="doc-card"
						href={resolve(`/dossiers/${f.id}/${d.id}`)}
						use:longpress={() => (docMenu = d)}
					>
						{#if d.thumb}
							<span class="doc-tile photo"
								><img src={d.thumb} alt="" loading="lazy" /><i
									class="type-badge"
									style:background={DOC_TYPES[d.type].color}
									><Icon name={DOC_TYPES[d.type].icon} /></i
								></span
							>
						{:else}
							<span class="doc-tile" style:background={DOC_TYPES[d.type].color}
								><Icon name={DOC_TYPES[d.type].icon} /></span
							>
						{/if}
						<b>{d.title}</b>
						<small>{ago(d.updatedAt)}</small>
					</a>
				{/each}
			</div>
		{:else}
			<div class="doc-rows">
				{#each docs as d (d.id)}
					<div class="doc-row">
						<a
							class="doc-row-main"
							href={resolve(`/dossiers/${f.id}/${d.id}`)}
							use:longpress={() => (docMenu = d)}
						>
							{#if d.thumb}
								<span class="doc-thumb"
									><img src={d.thumb} alt="" loading="lazy" /><i
										class="type-badge"
										style:background={DOC_TYPES[d.type].color}
										><Icon name={DOC_TYPES[d.type].icon} /></i
									></span
								>
							{:else}
								<DocIcon type={d.type} size={40} />
							{/if}
							<span class="fr-text"
								><b>{d.title}</b><small>{sub(d)} · {ago(d.updatedAt)}</small></span
							>
						</a>
						<button
							type="button"
							class="doc-more"
							aria-label="Menu de {d.title}"
							onclick={() => (docMenu = d)}><Icon name="dots-v" /></button
						>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<button
		class="fab"
		type="button"
		aria-label="Nouveau document"
		onclick={() => (newDoc = { start: null })}><Icon name="plus" /></button
	>
</main>

<FolderMenu folder={menu} onclose={() => (menu = null)} onedit={(x) => (editing = x)} home />
<DocMenu doc={docMenu} folderId={f.id} folders={data.folders} onclose={() => (docMenu = null)} />
<NewDocSheet
	open={!!newDoc}
	start={newDoc?.start ?? null}
	folderId={f.id}
	onclose={() => (newDoc = null)}
/>
<FolderSheet open={!!editing} folder={editing} tags={data.tags} onclose={() => (editing = null)} />
