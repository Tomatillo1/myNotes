<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		colorHex,
		SORTS,
		VIEW_COOKIE,
		type FolderSort,
		type FolderSummary,
		type ViewMode
	} from '$lib/folders';
	import { rememberView } from '$lib/folders-client';
	import { holdKeyboard } from '$lib/keyboard';
	import { longpress } from '$lib/longpress';
	import { network } from '$lib/online.svelte';
	import { showToast } from '$lib/toast.svelte';
	import { plural } from '$lib/text';
	import Avatar from '$lib/components/Avatar.svelte';
	import FolderMenu from '$lib/components/FolderMenu.svelte';
	import FolderSheet from '$lib/components/FolderSheet.svelte';
	import FolderVisual from '$lib/components/FolderVisual.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import TagDots from '$lib/components/TagDots.svelte';
	import TagsSheet from '$lib/components/TagsSheet.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let view = $derived<ViewMode>(data.view);
	let sheet = $state<'new' | 'tags' | null>(null);
	let editing = $state<FolderSummary | null>(null);
	let menu = $state<FolderSummary | null>(null);

	/** Filtres et tri dans l'adresse : le retour arrière et le rechargement les gardent. */
	function go(tags: string[], sort: FolderSort) {
		if (!network.online && tags.length > 1) {
			// La copie garde chaque tag seul, pas toutes leurs combinaisons
			showToast({ title: 'Hors ligne : un seul tag à la fois', tone: 'offline' });
			return;
		}
		const parts: string[] = [];
		if (tags.length) parts.push(`tags=${tags.join(',')}`);
		if (sort !== 'recents') parts.push(`tri=${sort}`);
		const s = parts.join('&');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + paramètres
		goto(resolve('/') + (s ? `?${s}` : ''), {
			replaceState: true,
			noScroll: true,
			keepFocus: true
		});
	}
	const toggleTag = (id: string) =>
		go(
			data.selected.includes(id) ? data.selected.filter((t) => t !== id) : [...data.selected, id],
			data.sort
		);

	function setView(v: ViewMode) {
		view = v;
		rememberView(VIEW_COOKIE.accueil, v);
	}
</script>

<svelte:head><title>Mes notes · myNotes</title></svelte:head>

{#snippet trashBtn()}
	<a
		class="trash-btn"
		href={resolve('/corbeille')}
		aria-label={data.trash ? `Corbeille (${plural(data.trash, 'élément')})` : 'Corbeille'}
		><Icon name="trash" /></a
	>
{/snippet}

<main class="content home">
	<header class="home-head">
		<h1 class="display">Mes notes</h1>
		<a class="home-avatar" href={resolve('/profil')} aria-label="Profil et réglages">
			<Avatar username={data.user.username} version={data.user.avatarVersion} />
		</a>
	</header>

	{#if data.total === 0}
		{#if data.trash}<div class="tag-bar end">{@render trashBtn()}</div>{/if}
		<!-- Accueil vide : c'est lui qui guide, pas de tutoriel -->
		<section class="home-empty">
			<div class="empty-art" aria-hidden="true">
				<span class="mark-page"><i></i><i></i><i></i><i></i><span class="mark-ribbon"></span></span>
			</div>
			<h2>Crée un dossier pour ton premier livre ou ton premier sujet</h2>
			<p>Tu y rangeras tes textes, tes images, tes arbres généalogiques et tes cartes.</p>
			<button class="btn btn-primary" type="button" onclick={() => (sheet = 'new')}
				><Icon name="plus" />Créer un dossier</button
			>
		</section>
	{:else}
		<a class="search-field" href={resolve('/recherche')} onclick={holdKeyboard}>
			<Icon name="search" />Rechercher dans mes notes
		</a>

		<div class="tag-bar">
			<div class="chip-row" role="group" aria-label="Filtrer par tags">
				{#if data.tags.length}
					<button
						type="button"
						class="chip"
						class:on={data.selected.length === 0}
						aria-pressed={data.selected.length === 0}
						onclick={() => go([], data.sort)}>Tous</button
					>
					{#each data.tags as t (t.id)}
						{@const on = data.selected.includes(t.id)}
						<button
							type="button"
							class="chip"
							class:on
							aria-pressed={on}
							onclick={() => toggleTag(t.id)}
							><i style:background={colorHex(t.color)}></i>{t.name}</button
						>
					{/each}
					<button type="button" class="chip dashed" onclick={() => (sheet = 'tags')}
						><Icon name="plus" />Tag</button
					>
				{:else}
					<button type="button" class="link-btn" onclick={() => (sheet = 'tags')}
						><Icon name="plus" />Créer un tag</button
					>
				{/if}
			</div>
			{@render trashBtn()}
		</div>

		<div class="list-bar">
			<span>
				{plural(data.folders.length, 'dossier')} ·
				<button
					type="button"
					class="sort-btn"
					onclick={() => go(data.selected, data.sort === 'recents' ? 'az' : 'recents')}
					aria-label="Changer le tri (actuel : {SORTS[data.sort]})"
					>{SORTS[data.sort]}<Icon name="sort" /></button
				>
			</span>
			<ViewToggle value={view} onchange={setView} />
		</div>

		{#if data.folders.length === 0}
			<div class="filter-empty">
				<p>Aucun dossier n’a tous ces tags.</p>
				<button type="button" class="btn btn-secondary" onclick={() => go([], data.sort)}
					>Retirer les filtres</button
				>
			</div>
		{:else if view === 'galerie'}
			<div class="folder-grid">
				{#each data.folders as f (f.id)}
					<a
						class="folder-card"
						href={resolve(`/dossiers/${f.id}`)}
						use:longpress={() => (menu = f)}
					>
						<FolderVisual folder={f} />
						<b>{f.name}</b>
						<small>{plural(f.documents, 'document')}</small>
						<TagDots ids={f.tagIds} tags={data.tags} max={1} />
					</a>
				{/each}
			</div>
		{:else}
			<div class="folder-rows">
				{#each data.folders as f (f.id)}
					<a
						class="folder-row"
						href={resolve(`/dossiers/${f.id}`)}
						use:longpress={() => (menu = f)}
					>
						<FolderVisual folder={f} class="small" />
						<span class="fr-text">
							<b>{f.name}</b>
							<small
								>{plural(f.documents, 'document')}
								<TagDots ids={f.tagIds} tags={data.tags} max={3} /></small
							>
						</span>
						<Icon name="chev" class="chev" />
					</a>
				{/each}
			</div>
		{/if}
	{/if}
</main>

{#if data.total > 0}
	<button class="fab" type="button" aria-label="Nouveau dossier" onclick={() => (sheet = 'new')}
		><Icon name="plus" /></button
	>
{/if}

<FolderSheet
	open={sheet === 'new' || !!editing}
	folder={editing}
	tags={data.tags}
	onclose={() => {
		sheet = null;
		editing = null;
	}}
	oncreated={(f) => goto(resolve(`/dossiers/${f.id}`))}
/>
<TagsSheet open={sheet === 'tags'} tags={data.tags} onclose={() => (sheet = null)} />
<FolderMenu folder={menu} onclose={() => (menu = null)} onedit={(f) => (editing = f)} />
