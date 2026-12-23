<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { network } from '$lib/online.svelte';

	// Données injoignables (hors ligne ou réseau coupé) : message dédié plutôt que « Oups »
	const offline = $derived(!network.online || page.status === 503);
</script>

<svelte:head><title>{page.status} · myNotes</title></svelte:head>

<div class="screen">
	<main class="content" style="display:grid;place-items:center">
		{#if offline}
			<EmptyState
				title="Pas de connexion"
				text="Cette page n’est pas disponible hors ligne. Tes notes déjà ouvertes, elles, restent consultables."
				cta={{ label: 'Retour à mes notes', href: resolve('/') }}
			/>
		{:else}
			<EmptyState
				title={page.status === 404 ? 'Page introuvable' : 'Oups, une erreur'}
				text={page.status === 404
					? 'Cette page n’existe pas.'
					: 'Quelque chose s’est mal passé. Réessaie dans un instant.'}
				cta={{ label: 'Retour à mes notes', href: resolve('/') }}
			/>
		{/if}
	</main>
</div>
