<script lang="ts" module>
	import type { SearchResult } from '$lib/search';
	/** Dernière recherche (en mémoire) : revenir d'un résultat retrouve la liste et sa position. */
	let last: { q: string; result: SearchResult; y: number; open: string[] } | null = null;
</script>

<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { beforeNavigate, goto, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { colorHex } from '$lib/folders';
	import { takeKeyboard } from '$lib/keyboard';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { bubbleInitials } from '$lib/relations';
	import DocIcon from '$lib/components/DocIcon.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Marked from '$lib/components/Marked.svelte';

	const FIRST = 5;
	let q = $state('');
	let result = $state<SearchResult | null>(null);
	let busy = $state(false);
	let err = $state<string | null>(null);
	let open = $state<string[]>([]);
	let input: HTMLInputElement | undefined = $state();
	let main: HTMLElement | undefined = $state();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let ctl: AbortController | undefined;

	onMount(() => {
		// location, pas page.url : au retour arrière, SvelteKit y remet l'adresse d'avant replaceState
		q = new URLSearchParams(location.search).get('q') ?? '';
		if (last && last.q === q.trim()) {
			result = last.result;
			open = last.open;
			const y = last.y;
			void tick().then(() => main?.scrollTo(0, y));
		} else if (q) search(0);
		if (!takeKeyboard(input!) && !q) input!.focus({ preventScroll: true });
		return () => {
			clearTimeout(timer);
			ctl?.abort();
		};
	});
	beforeNavigate(() => {
		if (result) last = { q: q.trim(), result, y: main?.scrollTop ?? 0, open };
	});

	function search(wait = 250) {
		clearTimeout(timer);
		ctl?.abort();
		err = null;
		const text = q.trim();
		if (text.length < 2) {
			result = null;
			busy = false;
			return;
		}
		busy = true;
		timer = setTimeout(async () => {
			const mine = (ctl = new AbortController());
			try {
				const r = await fetch(`/recherche/resultats?q=${encodeURIComponent(text)}`, {
					signal: mine.signal
				});
				const j = await r.json().catch(() => null);
				if (ctl !== mine) return;
				if (!r.ok) throw new Error(j?.message ?? 'Erreur, réessaie');
				result = j.result;
				open = [];
				main?.scrollTo(0, 0);
				// Recherche gardée dans l'adresse : le retour arrière la retrouve
				// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + paramètre
				replaceState(resolve('/recherche') + `?q=${encodeURIComponent(text)}`, {});
			} catch (x) {
				if (mine.signal.aborted) return;
				result = null;
				err = navigator.onLine ? (x as Error).message : 'La recherche demande une connexion.';
			}
			busy = false;
		}, wait);
	}
	function clear() {
		q = '';
		search();
		input?.focus();
	}
	function cancel() {
		if (navMemory.inApp && history.length > 1) history.back();
		else void goto(resolve('/'));
	}
	const hide = () => {
		if (document.activeElement === input) input?.blur();
	};
</script>

<svelte:head><title>Recherche · myNotes</title></svelte:head>

<main class="content search-page" bind:this={main} ontouchmove={hide}>
	<div class="sp-head">
		<div class="sp-field">
			<Icon name="search" />
			<input
				bind:this={input}
				bind:value={q}
				type="text"
				enterkeyhint="search"
				autocomplete="off"
				autocorrect="off"
				placeholder="Rechercher dans mes notes"
				aria-label="Rechercher dans mes notes"
				oninput={() => search()}
				onkeydown={(e) => {
					if (e.key !== 'Enter') return;
					search(0);
					input?.blur();
				}}
			/>
			{#if busy}<span class="spinner"></span>{/if}
			{#if q}
				<button type="button" aria-label="Effacer" onclick={clear}
					><Icon name="x-circle-fill" /></button
				>
			{/if}
		</div>
		<button type="button" class="sp-cancel" onclick={cancel}>Annuler</button>
	</div>

	{#if err}
		<p class="sp-note" role="alert">{err}</p>
	{:else if result}
		{#if result.corrected}
			<p class="sp-note">Résultats pour « {result.corrected} » (orthographe corrigée)</p>
		{/if}
		{#each result.groups as g (g.kind)}
			{@const all = open.includes(g.kind)}
			<section>
				<h2 class="sp-group">{g.label} · {g.hits.length}{g.more ? '+' : ''}</h2>
				{#each all ? g.hits : g.hits.slice(0, FIRST) as h (h.id)}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- adresse interne construite par le serveur -->
					<a class="sp-row" href={h.href}>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{#if h.kind === 'document'}
							<DocIcon type={h.docType!} size={40} />
						{:else}
							<span
								class="sp-ico"
								class:round={h.kind === 'personne'}
								style:background={h.color ? colorHex(h.color) : '#66768c'}
							>
								{#if h.photo}<img src={h.photo} alt="" />
								{:else if h.kind === 'personne'}{bubbleInitials(h.title)}
								{:else}<Icon
										name={h.kind === 'lieu'
											? 'map-pin-fill'
											: h.kind === 'lien'
												? 'line-segments'
												: 'folder'}
									/>{/if}
							</span>
						{/if}
						<span class="sp-txt">
							<b><Marked text={h.title} terms={result.terms} /></b>
							<small
								>{#if h.text}<Marked text={h.text} terms={result.terms} />{/if}{#if h.where}{h.text
										? ' · '
										: ''}<i>{h.where}</i>{/if}</small
							>
						</span>
					</a>
				{/each}
				{#if !all && g.hits.length > FIRST}
					<button type="button" class="link-btn sp-more" onclick={() => (open = [...open, g.kind])}
						>{g.hits.length - FIRST === 1
							? 'Voir 1 autre résultat'
							: `Voir les ${g.hits.length - FIRST} autres`}</button
					>
				{/if}
			</section>
		{:else}
			<p class="sp-empty">
				{#if result.terms.length}Rien trouvé pour « {q.trim()} ».{/if}
			</p>
		{/each}
	{:else if !busy}
		<p class="sp-empty">
			Un mot, un nom, un lieu, une date : la recherche regarde dans toutes tes notes.
		</p>
	{/if}
</main>
