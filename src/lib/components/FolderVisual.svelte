<script lang="ts">
	import { colorHex } from '$lib/folders';
	import Icon from './Icon.svelte';

	/** Image d'un dossier, ou à défaut son icône sur un aplat de sa couleur. */
	type Props = {
		folder: { imageUrl: string | null; icon: string; color: string };
		class?: string;
	};
	let { folder, class: cls = '' }: Props = $props();
</script>

<div class="folder-visual {cls}" style:--fc={colorHex(folder.color)}>
	{#if folder.imageUrl}
		<img src={folder.imageUrl} alt="" loading="lazy" decoding="async" />
	{:else}
		<Icon name="f-{folder.icon}" />
	{/if}
</div>
