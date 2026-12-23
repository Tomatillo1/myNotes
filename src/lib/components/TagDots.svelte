<script lang="ts">
	import { colorHex, type TagSummary } from '$lib/folders';

	/** Tags d'un dossier en petit : pastille de couleur + nom, `max` puis « +N ». */
	type Props = { ids: string[]; tags: TagSummary[]; max?: number };
	let { ids, tags, max = 2 }: Props = $props();
	const list = $derived(
		ids.map((id) => tags.find((t) => t.id === id)).filter((t): t is TagSummary => !!t)
	);
</script>

{#if list.length}
	<span class="tag-dots">
		{#each list.slice(0, max) as t (t.id)}
			<span><i style:background={colorHex(t.color)}></i>{t.name}</span>
		{/each}
		{#if list.length > max}<span class="more">+{list.length - max}</span>{/if}
	</span>
{/if}
