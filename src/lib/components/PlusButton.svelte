<script lang="ts">
	import Icon from './Icon.svelte';
	type Props = { onclick: () => void; size?: number; label?: string };
	let { onclick, size = 34, label = 'Ajouter' }: Props = $props();
</script>

<button
	class="plus-btn"
	type="button"
	style:width="{size}px"
	style:height="{size}px"
	aria-label={label}
	onclick={(e) => {
		e.preventDefault();
		e.stopPropagation();
		onclick();
	}}><Icon name="plus" /></button
>
