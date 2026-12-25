<script lang="ts">
	import { colorHex } from '$lib/folders';
	import type { PinT, Place } from '$lib/map';
	import { findPlaces, mapApi } from '$lib/map-client';
	import { network } from '$lib/online.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from '../Icon.svelte';
	import MapView from './MapView.svelte';
	import PinSheet, { type PinTarget } from './PinSheet.svelte';
	import PinsSheet from './PinsSheet.svelte';

	/** Document Carte (maquette 3) : recherche de lieu, épingles, fiche en bas, liste. */
	type Props = {
		docId: string;
		initial: PinT[];
		tiles: string;
		listOpen: boolean;
		start?: string | null;
	};
	let { docId, initial, tiles, start = null, listOpen = $bindable(false) }: Props = $props();

	// Chargé une fois : ensuite c'est l'écran qui fait foi (chaque modification renvoie la liste)
	// svelte-ignore state_referenced_locally
	let pins = $state<PinT[]>(initial);
	// svelte-ignore state_referenced_locally
	const api = mapApi(docId);
	let view: MapView | undefined = $state();
	// svelte-ignore state_referenced_locally
	let selected = $state<string | null>(initial.some((p) => p.id === start) ? start : null);
	let form = $state<PinTarget | null>(null);
	let preview = $state<Place | null>(null);
	let move = $state<{ id: string; to: { lat: number; lng: number } | null } | null>(null);
	let busy = $state(false);
	const sel = $derived(pins.find((p) => p.id === selected));
	const movingPin = $derived(pins.find((p) => p.id === move?.id));

	// ---- Recherche de lieu (pendant la frappe, la dernière réponse gagne)
	let q = $state('');
	let results = $state<Place[] | null>(null);
	let searching = $state(false);
	let searchErr = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ctl: AbortController | undefined;

	function search(wait = 350) {
		clearTimeout(timer);
		ctl?.abort();
		searchErr = null;
		const text = q.trim();
		if (text.length < 2) {
			results = null;
			searching = false;
			return;
		}
		searching = true;
		timer = setTimeout(async () => {
			const mine = (ctl = new AbortController());
			try {
				const r = await findPlaces(text, mine.signal);
				if (ctl === mine) results = r;
			} catch (x) {
				if (mine.signal.aborted) return;
				results = null;
				searchErr = network.online ? (x as Error).message : 'La recherche demande une connexion';
			}
			if (ctl === mine) searching = false;
		}, wait);
	}
	function clearSearch() {
		q = '';
		search();
	}
	function choose(p: Place) {
		(document.activeElement as HTMLElement | null)?.blur();
		clearSearch();
		selected = null;
		preview = p;
		view?.show(p);
	}

	function done(list: PinT[], focus: string | null) {
		pins = list;
		preview = null;
		selected = focus;
		if (focus) view?.reveal(focus);
	}

	async function place() {
		if (!move?.to) return;
		busy = true;
		try {
			const { id, to } = move;
			pins = await api.update(id, to);
			move = null;
			selected = id;
			showToast({ title: 'Épingle déplacée' });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
	function cancelMove() {
		selected = move?.id ?? null;
		move = null;
	}
</script>

<div class="tree-wrap map-wrap">
	<MapView
		bind:this={view}
		{start}
		{pins}
		{tiles}
		{selected}
		{preview}
		moving={move?.id ?? null}
		onopen={(id) => {
			preview = null;
			selected = id;
			view?.reveal(id);
		}}
		onlong={(lat, lng) => {
			if (!network.online) {
				showToast({
					title: 'Pas de connexion',
					sub: 'Cette action a besoin d’internet',
					tone: 'offline'
				});
				return;
			}
			selected = null;
			preview = null;
			form = { mode: 'new', lat, lng, name: '' };
		}}
		onbackground={() => {
			selected = null;
			results = null;
			(document.activeElement as HTMLElement | null)?.blur();
		}}
		onmoved={(lat, lng) => {
			if (move) move.to = { lat, lng };
		}}
	/>

	{#if move}
		<p class="map-tip" role="status">Glisse l’épingle, ou touche la carte à l’endroit voulu</p>
	{:else}
		<div class="map-search">
			<div class="ms-bar">
				<Icon name="search" />
				<input
					type="text"
					enterkeyhint="search"
					autocomplete="off"
					autocorrect="off"
					placeholder="Chercher un lieu"
					aria-label="Chercher un lieu"
					bind:value={q}
					oninput={() => search()}
					onkeydown={(e) => e.key === 'Enter' && search(0)}
				/>
				{#if searching}<span class="spinner"></span>{/if}
				{#if q}
					<button type="button" aria-label="Effacer" onclick={clearSearch}><Icon name="x" /></button
					>
				{/if}
			</div>
			{#if searchErr}
				<p class="ms-note" role="alert">{searchErr}</p>
			{:else if results}
				<div class="ms-list">
					{#each results as p, i (i)}
						<button type="button" class="ms-row" onclick={() => choose(p)}>
							<Icon name="map-pin" /><span><b>{p.name}</b><small>{p.where}</small></span>
						</button>
					{:else}
						<p class="ms-note">
							Aucun lieu trouvé. Tu peux aussi appuyer longuement sur la carte pour poser une
							épingle.
						</p>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	{#if !network.online}
		<p class="map-off">Carte indisponible hors connexion. Tes épingles sont dans « Liste ».</p>
	{/if}

	{#if move && movingPin}
		<section class="map-card" aria-label="Déplacer l’épingle">
			<div class="mc-head">
				<i style:background={colorHex(movingPin.color)}></i>
				<h3>{movingPin.name}</h3>
			</div>
			<div class="mc-actions">
				<button type="button" class="btn btn-secondary" onclick={cancelMove}>Annuler</button>
				<button type="button" class="btn btn-primary" disabled={!move.to || busy} onclick={place}
					>Placer ici</button
				>
			</div>
		</section>
	{:else if preview}
		{@const p = preview}
		<section class="map-card" aria-label="Lieu trouvé">
			<div class="mc-head">
				<h3>{p.name}</h3>
				<button type="button" class="mc-x" aria-label="Fermer" onclick={() => (preview = null)}
					><Icon name="x" /></button
				>
			</div>
			{#if p.where}<p class="mc-date">{p.where}</p>{/if}
			<button
				type="button"
				class="btn btn-primary mc-pin"
				onclick={() => (form = { mode: 'new', lat: p.lat, lng: p.lng, name: p.name })}
				><Icon name="map-pin" />Épingler ce lieu</button
			>
		</section>
	{:else if sel}
		{@const p = sel}
		<section class="map-card" aria-label="Fiche de {p.name}">
			<div class="mc-head">
				<i style:background={colorHex(p.color)}></i>
				<h3>{p.name}</h3>
				<button type="button" class="mc-x" aria-label="Fermer" onclick={() => (selected = null)}
					><Icon name="x" /></button
				>
			</div>
			{#if p.date}<p class="mc-date">{p.date}</p>{/if}
			{#if p.note}<p class="mc-note">{p.note}</p>{/if}
			<div class="mc-actions">
				<button
					type="button"
					class="btn btn-secondary"
					onclick={() => (form = { mode: 'edit', id: p.id })}><Icon name="edit" />Modifier</button
				>
				<button
					type="button"
					class="btn btn-secondary"
					onclick={() => {
						move = { id: p.id, to: null };
						selected = null;
					}}><Icon name="move" />Déplacer</button
				>
			</div>
		</section>
	{:else if pins.length}
		<div class="tree-tools map-tools">
			<button
				type="button"
				class="tree-tool"
				aria-label="Voir toutes les épingles"
				onclick={() => view?.fit()}><Icon name="arrows-out" /></button
			>
		</div>
	{:else}
		<section class="map-card map-empty">
			<h3>Pose ta première épingle</h3>
			<p>Cherche un lieu en haut, ou appuie longuement sur la carte à l’endroit voulu.</p>
		</section>
	{/if}
</div>

<PinSheet target={form} {pins} {api} onclose={() => (form = null)} ondone={done} />
<PinsSheet
	open={listOpen}
	{pins}
	onclose={() => (listOpen = false)}
	ongo={(id) => {
		listOpen = false;
		if (move) return;
		preview = null;
		selected = id;
		view?.focus(id);
	}}
/>
