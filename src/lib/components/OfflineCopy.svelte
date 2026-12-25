<script lang="ts">
	import { ago } from '$lib/documents';
	import { copy } from '$lib/offline-copy.svelte';
	import { megas } from '$lib/offline-list';
	import { plural } from '$lib/text';
	import Icon from './Icon.svelte';

	/** Profil › Lecture hors ligne : ce qui est gardé sur cet appareil. */
	const i = $derived(copy.info);
</script>

<div class="set-label">Lecture hors ligne</div>
<div class="copy-card">
	<Icon name={i?.full && !copy.busy ? 'check' : 'clock'} />
	<span>
		{#if copy.busy && copy.total > 3}
			<b>Copie en cours…</b><small>{copy.done} sur {copy.total}</small>
		{:else if i}
			<b
				>{i.full
					? 'Toutes tes notes sont sur cet appareil'
					: 'Une partie de tes notes est sur cet appareil'}</b
			><small
				>{plural(i.docs, 'document')} · {megas(i.bytes)} · {ago(
					new Date(i.at).toISOString()
				)}</small
			>
		{:else}
			<b>Pas encore de copie</b><small>Elle se fait toute seule quand l’appli est ouverte</small>
		{/if}
	</span>
</div>
