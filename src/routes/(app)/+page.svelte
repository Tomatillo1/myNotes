<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Mes notes · myNotes</title></svelte:head>

<main class="content home">
	<header class="home-head">
		<h1 class="display">Mes notes</h1>
		<a class="home-avatar" href={resolve('/profil')} aria-label="Profil et réglages">
			<Avatar username={data.user.username} version={data.user.avatarVersion} />
		</a>
	</header>

	<div class="search-field" aria-disabled="true">
		<Icon name="search" />Rechercher dans mes notes
	</div>

	<!-- Accueil vide : c'est lui qui guide, pas de tutoriel -->
	<section class="home-empty">
		<div class="empty-art" aria-hidden="true">
			<span class="mark-page"><i></i><i></i><i></i><i></i><span class="mark-ribbon"></span></span>
		</div>
		<h2>Crée un dossier pour ton premier livre ou ton premier sujet</h2>
		<p>Tu y rangeras tes textes, tes images, tes arbres généalogiques et tes cartes.</p>
		<button class="btn btn-primary" type="button" disabled
			><Icon name="plus" />Créer un dossier</button
		>
		<p class="soon"><Icon name="clock" />Les dossiers arrivent à l’étape 1.</p>
	</section>
</main>
