<script lang="ts">
	import { initials } from '$lib/text';

	/**
	 * Photo de profil (ou initiales).
	 * Sans `url` : ma photo ; avec `url` (même null) : celle d'un autre compte.
	 */
	type Props = { username: string; version: number | null; xl?: boolean; url?: string | null };
	let { username, version, xl = false, url }: Props = $props();
	const src = $derived(url === undefined ? (version ? `/profil/avatar?v=${version}` : null) : url);
</script>

{#if src}
	<img {src} alt="" width={xl ? 96 : 44} height={xl ? 96 : 44} />
{:else}
	{initials(username)}
{/if}
