<script lang="ts">
	import { segments } from '$lib/search';

	/** Texte avec les mots cherchés surlignés. */
	let { text, terms }: { text: string; terms: string[] } = $props();
</script>

{#each segments(text, terms) as s, i (i)}{#if s.on}<mark class="hit">{s.t}</mark
		>{:else}{s.t}{/if}{/each}
