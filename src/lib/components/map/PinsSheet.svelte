<script lang="ts">
	import { onMount } from 'svelte';
	import { colorHex } from '$lib/folders';
	import { PIN_SORTS, sortPins, type PinSort, type PinT } from '$lib/map';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';

	/** Toutes les épingles : recherche, tri ; toucher une ligne montre le lieu sur la carte. */
	type Props = { open: boolean; pins: PinT[]; onclose: () => void; ongo: (id: string) => void };
	let { open, pins, onclose, ongo }: Props = $props();
	const KEY = 'mynotes:tri-epingles';
	const SORTS = Object.keys(PIN_SORTS) as PinSort[];
	let q = $state('');
	let sort = $state<PinSort>('ajout');
	onMount(() => {
		const s = localStorage.getItem(KEY) as PinSort | null;
		if (s && s in PIN_SORTS) sort = s;
	});
	const list = $derived.by(() => {
		const n = q.trim().toLocaleLowerCase('fr');
		return sortPins(pins, sort).filter(
			(p) => !n || `${p.name} ${p.date} ${p.note}`.toLocaleLowerCase('fr').includes(n)
		);
	});
	$effect(() => {
		if (!open) q = '';
	});
</script>

<Sheet {open} label="Épingles" {onclose}>
	<h3 class="sheet-title">{pins.length} épingle{pins.length > 1 ? 's' : ''}</h3>
	{#if pins.length > 6}
		<input
			class="text-input"
			placeholder="Chercher dans mes épingles"
			aria-label="Chercher une épingle"
			bind:value={q}
		/>
	{/if}
	{#if pins.length > 1}
		<div class="fam-chips pin-sorts" role="radiogroup" aria-label="Trier par">
			{#each SORTS as s (s)}
				<button
					type="button"
					role="radio"
					aria-checked={sort === s}
					class="fam-chip"
					class:on={sort === s}
					onclick={() => {
						sort = s;
						localStorage.setItem(KEY, s);
					}}>{PIN_SORTS[s]}</button
				>
			{/each}
		</div>
	{/if}
	<div class="pick-list">
		{#each list as p (p.id)}
			<button type="button" class="pick-row pin-row" onclick={() => ongo(p.id)}>
				<span class="pin-ico" style:color={colorHex(p.color)}><Icon name="map-pin-fill" /></span>
				<span class="pick-txt"
					><b>{p.name}</b>{#if p.note}<small>{p.note}</small>{/if}</span
				>
				{#if p.date}<span class="pin-date">{p.date}</span>{/if}
			</button>
		{:else}
			<p class="sheet-note">
				{pins.length ? 'Aucune épingle ne correspond.' : 'Pas encore d’épingle sur cette carte.'}
			</p>
		{/each}
	</div>
</Sheet>
