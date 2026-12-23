<script lang="ts">
	import './layout.css';
	import IconSprite from '$lib/components/IconSprite.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { DEFAULT_SHARE, type Share } from '$lib/share';

	let { children } = $props();

	// Aperçu du lien partagé ; une page peut le remplacer en renvoyant `share` (invitation)
	const share = $derived((page.data.share as Share | undefined) ?? DEFAULT_SHARE);

	// Hors ligne, les navigations restent dans l'appli : le service worker sert les pages
	// déjà vues, sinon la page « Pas de connexion ».

	// iOS ignore user-scalable=no : on bloque le pincement (gestes propriétaires de Safari).
	onMount(() => {
		const block = (e: Event) => e.preventDefault();
		const events = ['gesturestart', 'gesturechange', 'gestureend'];
		for (const ev of events) document.addEventListener(ev, block, { passive: false });

		// Clavier refermé : le navigateur peut laisser la page décalée (barre d'onglets cachée
		// en bas). On la remet en place dès que la zone visible reprend toute la hauteur.
		const vv = window.visualViewport;
		const realign = () => {
			if (!vv || vv.height < window.innerHeight - 80) return; // clavier encore ouvert
			if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
				window.scrollTo(0, 0);
				document.documentElement.scrollTop = document.body.scrollTop = 0;
			}
		};
		vv?.addEventListener('resize', realign);
		document.addEventListener('focusout', realign);
		return () => {
			for (const ev of events) document.removeEventListener(ev, block);
			vv?.removeEventListener('resize', realign);
			document.removeEventListener('focusout', realign);
		};
	});
</script>

<svelte:head>
	<meta name="description" content={share.description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="myNotes" />
	<meta property="og:locale" content="fr_FR" />
	<meta property="og:title" content={share.title} />
	<meta property="og:description" content={share.description} />
	<meta property="og:image" content="{page.url.origin}/og.png" />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="myNotes : un carnet de notes" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<IconSprite />
{@render children()}

<!-- Téléphone à l'horizontale : myNotes s'utilise à la verticale (iOS ignore l'orientation du manifest) -->
<div class="rotate-hint" aria-hidden="true">
	<span class="rotate-phone"><Icon name="notebook" /></span>
	<b>Tourne ton téléphone</b>
	<p>myNotes s’utilise à la verticale.</p>
</div>
