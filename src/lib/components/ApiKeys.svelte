<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { ago } from '$lib/documents';
	import { showToast } from '$lib/toast.svelte';
	import ConfirmSheet from './ConfirmSheet.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Profil › Clé API (maquette 5) : liste, création (clé montrée une seule fois), suppression. */
	type Key = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
	let { keys }: { keys: Key[] } = $props();

	let open = $state(false);
	let name = $state('');
	let made = $state<string | null>(null);
	let copied = $state(false);
	let err = $state<string | null>(null);
	let busy = $state(false);
	let target = $state<Key | null>(null);

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

	async function send(url: string, method: string, b?: unknown) {
		const r = await fetch(url, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: b ? JSON.stringify(b) : undefined
		});
		const j = await r.json().catch(() => null);
		if (!r.ok) throw new Error(j?.message ?? 'Erreur, réessaie');
		return j.result;
	}
	async function create(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		err = null;
		try {
			made = (await send('/profil/cles', 'POST', { name })).key;
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(made!);
			copied = true;
			showToast({ title: 'Clé copiée' });
		} catch {
			showToast({ tone: 'error', title: 'Copie impossible : sélectionne la clé à la main' });
		}
	}
	function close() {
		open = false;
		made = null;
		copied = false;
	}
	async function remove() {
		const k = target!;
		busy = true;
		try {
			await send(`/profil/cles/${k.id}`, 'DELETE');
			target = null;
			await invalidateAll();
			showToast({ title: 'Clé supprimée', sub: k.name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<div class="set-label">Clé API</div>
<div class="api-card">
	<p>
		Génère une clé API pour connecter un assistant IA ou un autre outil à tes notes. Si tu n’en as
		pas l’usage, ignore cette partie.
	</p>
	{#each keys as k (k.id)}
		<div class="key-row">
			<Icon name="key" />
			<span
				><b>{k.name}</b><small
					>Créée le {day(k.createdAt)} · {k.lastUsedAt
						? `utilisée ${ago(k.lastUsedAt)}`
						: 'jamais utilisée'}</small
				></span
			>
			<button
				type="button"
				class="btn-text danger"
				aria-label="Supprimer la clé {k.name}"
				onclick={() => (target = k)}>Supprimer</button
			>
		</div>
	{/each}
	<button
		class="btn btn-secondary"
		type="button"
		onclick={() => {
			name = '';
			err = null;
			open = true;
		}}><Icon name="plus" />Générer une clé API</button
	>
</div>

<Sheet {open} label="Clé API" locked onclose={close}>
	{#if made}
		<h3 class="sheet-title">Copie ta clé maintenant</h3>
		<p class="sheet-note">
			Elle ne sera plus jamais affichée. Garde-la secrète : elle permet de lire et de modifier tes
			notes.
		</p>
		<code class="key-value">{made}</code>
		<div class="sheet-actions">
			<button type="button" class="btn btn-secondary" onclick={copy}
				>{#if copied}<Icon name="check" />Copiée{:else}Copier{/if}</button
			>
			<button type="button" class="btn btn-primary" onclick={close}>C’est fait</button>
		</div>
	{:else}
		<form onsubmit={create} novalidate>
			<h3 class="sheet-title">Nouvelle clé API</h3>
			<label class="pf-label" for="key-name">Pour quel outil ?</label>
			<input
				id="key-name"
				class="text-input"
				maxlength="40"
				placeholder="Ex. Hermes"
				bind:value={name}
			/>
			{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
			<button class="btn btn-primary ff-submit" type="submit" disabled={busy}>Générer</button>
		</form>
	{/if}
</Sheet>

<ConfirmSheet
	open={!!target}
	title="Supprimer la clé « {target?.name ?? ''} » ?"
	text="L’outil qui l’utilise n’aura plus accès à tes notes. Tes notes ne changent pas."
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (target = null)}
/>
