<script lang="ts">
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
	import { afterListNavigation, rememberScroll } from '$lib/nav-memory.svelte';
	import { network } from '$lib/online.svelte';
	import { showToast } from '$lib/toast.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import PullToRefresh from '$lib/components/PullToRefresh.svelte';
	import Toast from '$lib/components/Toast.svelte';

	let { children } = $props();

	// Filtres et position de chaque liste gardés en mémoire jusqu'au relancement / rafraîchissement
	beforeNavigate(({ from }) => {
		if (from) rememberScroll(from.url);
	});
	afterNavigate(({ from, to }) => {
		if (to) afterListNavigation(from?.url ?? null, to.url);
	});

	/**
	 * Transitions légères entre pages (View Transitions : le navigateur fait un fondu de deux
	 * captures). Pas d'animation si « Réduire les animations » est activé, ni quand seuls les
	 * filtres changent.
	 */
	onNavigate((nav) => {
		if (
			!document.startViewTransition ||
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			nav.from?.url.pathname === nav.to?.url.pathname ||
			nav.willUnload
		)
			return;
		document.documentElement.dataset.nav = nav.type === 'popstate' ? 'back' : 'forward';
		return new Promise((done) => {
			document.startViewTransition(async () => {
				done();
				await nav.complete;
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
		'.sheet .btn-primary',
		'.btn-danger'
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
