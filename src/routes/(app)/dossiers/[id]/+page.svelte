<script lang="ts">
	import { resolve } from '$app/paths';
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
			<span>{plural(f.documents, 'document')}</span>
			<ViewToggle value={view} onchange={setView} />
		</div>

		{#if f.documents === 0}
			<div class="doc-empty">
				<h2>Ajoute ton premier document</h2>
				<div class="doc-empty-btns">
					<button type="button" class="doc-type-btn" disabled
						><span class="dt" style:background="#4a6fa5"><Icon name="doc-texte" /></span
						>Texte</button
					>
					<button type="button" class="doc-type-btn" disabled
						><span class="dt" style:background="#4f8a68"><Icon name="doc-image" /></span
						>Image</button
					>
				</div>
				<p class="soon"><Icon name="clock" />Les documents arrivent à l’étape 2.</p>
			</div>
		{/if}
	</div>
</main>

<FolderMenu folder={menu} onclose={() => (menu = null)} onedit={(x) => (editing = x)} home />
<FolderSheet open={!!editing} folder={editing} tags={data.tags} onclose={() => (editing = null)} />
