<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate, goto, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { afterListNavigation, rememberScroll } from '$lib/nav-memory.svelte';
	import { network } from '$lib/online.svelte';
	import { startCopy } from '$lib/offline-copy.svelte';
	import { showToast } from '$lib/toast.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import PullToRefresh from '$lib/components/PullToRefresh.svelte';
	import Toast from '$lib/components/Toast.svelte';

	let { children } = $props();

	// Filtres et position de chaque liste gardés en mémoire jusqu'au relancement / rafraîchissement
	beforeNavigate(({ from }) => {
		if (from) rememberScroll(from.url);
	});
	afterNavigate(({ from, to, type }) => {
		if (to) afterListNavigation(from?.url ?? null, to.url, type === 'popstate');
	});

	onMount(() => {
		// Page rouverte sans réseau : le service worker passe par l'accueil, on va où il faut
		const open = page.url.searchParams.get('ouvrir');
		if (open && /^\/(?![/\\])/.test(open))
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- page de l'appli, vérifiée
			void goto(open, { replaceState: true });
		return startCopy();
	});

	/**
	 * Transitions légères entre pages (View Transitions) : la nouvelle page arrive de la droite,
	 * le retour revient de la gauche (voir app.css). Rien si « Réduire les animations » est activé,
	 * si seuls les filtres changent, ou si le téléphone a déjà animé le retour (glisser du bord).
	 */
	let alreadyAnimated = false;
	onMount(() => {
		const pop = (e: PopStateEvent) =>
			(alreadyAnimated = (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true);
		window.addEventListener('popstate', pop, true);
		return () => window.removeEventListener('popstate', pop, true);
	});
	onNavigate((nav) => {
		const skip = nav.type === 'popstate' && alreadyAnimated;
		alreadyAnimated = false;
		if (
			skip ||
			!document.startViewTransition ||
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			nav.from?.url.pathname === nav.to?.url.pathname ||
			nav.willUnload
		)
			return;
		const depth = (p?: string) => (p === '/' ? 0 : (p?.split('/').length ?? 0));
		const back =
			nav.type === 'popstate' || depth(nav.to?.url.pathname) < depth(nav.from?.url.pathname);
		document.documentElement.dataset.nav = back ? 'back' : 'forward';
		return new Promise((done) => {
			document.startViewTransition(async () => {
				done();
				await nav.complete.catch(() => {});
			});
		});
	});

	/**
	 * Hors ligne : tout se consulte, mais ce qui a besoin d'internet (ajouter, modifier) est grisé, et un toucher l'explique au lieu d'échouer.
	 */
	const NEEDS_NET = [
		'.plus-btn',
		'.fab',
		'.chip.dashed',
		'.home-empty .btn-primary',
		'.option-list button',
		'.tag-line',
		'.avatar-edit',
		'.seg-theme button',
		'button[type="submit"]',
		'.sheet .btn-primary:not([data-local])',
		'.btn-danger',
		'.tag-bar .link-btn',
		'.doc-empty button',
		'.tree-empty button',
		'.tc-plus',
		'.tag-act',
		'.tag-main',
		'.pi-actions button',
		'.mc-actions button',
		'.mc-pin',
		'[aria-label="Nouvelle bulle"]',
		'[aria-label="Ranger les bulles"]',
		'.trash-back',
		'.trash-empty',
		'.trash-row .doc-more',
		'.api-card button'
	].join(', ');
	$effect(() => {
		document.documentElement.classList.toggle('is-offline', !network.online);
		if (network.online) return;
		const block = (e: Event) => {
			const el = (e.target as Element | null)?.closest?.(NEEDS_NET);
			if (!el) return;
			e.preventDefault();
			e.stopPropagation();
			showToast({
				title: 'Pas de connexion',
				sub: 'Cette action a besoin d’internet',
				tone: 'offline'
			});
		};
		document.addEventListener('click', block, true);
		return () => document.removeEventListener('click', block, true);
	});
</script>

<div class="screen">
	<OfflineBanner />
	{@render children()}
	<Toast />
	<PullToRefresh />
</div>
