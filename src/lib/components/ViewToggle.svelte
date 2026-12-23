<script lang="ts">
	import type { ViewMode } from '$lib/folders';
	import Icon from './Icon.svelte';

	/** Affichage galerie / lignes (comme Google Drive). */
	type Props = { value: ViewMode; onchange: (v: ViewMode) => void };
	let { value, onchange }: Props = $props();
</script>

<div class="view-toggle" role="radiogroup" aria-label="Affichage">
	<button
		type="button"
		role="radio"
		aria-checked={value === 'galerie'}
		aria-label="Galerie"
		class:on={value === 'galerie'}
		onclick={() => onchange('galerie')}><Icon name="grid" /></button
	>
	<button
		type="button"
		role="radio"
		aria-checked={value === 'lignes'}
		aria-label="Lignes"
		class:on={value === 'lignes'}
		onclick={() => onchange('lignes')}><Icon name="list" /></button
	>
</div>
