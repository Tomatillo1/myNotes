<script lang="ts">
	import { onMount } from 'svelte';
	import { stopCopy } from '$lib/offline-copy.svelte';

	let { children } = $props();
	// Personne n'est connecté : aucune note ne reste sur l'appareil
	onMount(stopCopy);
</script>

<div class="screen">
	<main class="auth">
		{@render children()}
	</main>
</div>
