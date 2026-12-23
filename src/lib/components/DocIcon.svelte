<script lang="ts">
	import { DOC_TYPES, type DocType } from '$lib/documents';
	import Icon from './Icon.svelte';

	/** Icône d'un type de document sur sa couleur (toujours la même couleur par type). */
	type Props = { type: DocType; size?: number; class?: string };
	let { type, size = 42, class: cls = '' }: Props = $props();
</script>

<span
	class="doc-icon {cls}"
	style:background={DOC_TYPES[type].color}
	style:width="{size}px"
	style:height="{size}px"
	style:--is="{Math.round(size * 0.5)}px"><Icon name={DOC_TYPES[type].icon} /></span
>
