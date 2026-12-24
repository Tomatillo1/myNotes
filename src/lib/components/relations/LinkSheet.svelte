<script lang="ts" module>
	/** Ajouter un lien depuis une bulle, ou modifier un lien existant. */
	export type LinkTarget = { mode: 'add'; from: string } | { mode: 'edit'; id: string };
</script>

<script lang="ts">
	import { COLOR_KEYS } from '$lib/folders';
	import { bubbleInitials, linkIssue, nodeColor, type Graph } from '$lib/relations';
	import type { RelApi } from '$lib/relations-client';
	import { showToast } from '$lib/toast.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';
	import LineSample from './LineSample.svelte';

	/**
	 * Lien : avec une bulle existante (liste + recherche) ou une nouvelle bulle (juste son nom),
	 * type (ou « Nouveau type »), sens si le type a une flèche, note facultative.
	 */
	type Props = {
		target: LinkTarget | null;
		graph: Graph;
		api: RelApi;
		onclose: () => void;
		ondone: (g: Graph) => void;
		/** Ouvre la feuille « Nouveau type » ; le type créé est choisi d'office */
		onnewtype: () => void;
		/** Type tout juste créé (à choisir) */
		newType: string | null;
	};
	let { target, graph, api, onclose, ondone, onnewtype, newType }: Props = $props();

	let fresh = $state(false); // nouvelle bulle
	let pick = $state<string | null>(null);
	let name = $state('');
	let q = $state('');
	let typeId = $state<string | null>(null);
	let reverse = $state(false); // sens : l'autre → cette bulle
	let note = $state('');
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state(false);

	const editing = $derived(
		target?.mode === 'edit' ? graph.links.find((l) => l.id === target.id) : null
	);
	const fromId = $derived(target?.mode === 'add' ? target.from : (editing?.from ?? null));
	const me = $derived(graph.nodes.find((n) => n.id === fromId));
	const other = $derived(
		editing ? graph.nodes.find((n) => n.id === editing.to) : graph.nodes.find((n) => n.id === pick)
	);
	const type = $derived(graph.types.find((t) => t.id === typeId));

	let openedFor: LinkTarget | null = null;
	$effect(() => {
		if (target === openedFor) return;
		openedFor = target;
		err = null;
		q = '';
		name = '';
		reverse = false;
		if (!target) return;
		if (target.mode === 'edit') {
			const l = graph.links.find((x) => x.id === target.id);
			typeId = l?.typeId ?? null;
			note = l?.note ?? '';
			pick = l?.to ?? null;
			fresh = false;
		} else {
			typeId = graph.types.length === 1 ? graph.types[0].id : null;
			note = '';
			pick = null;
			fresh = graph.nodes.length <= 1;
		}
	});
	$effect(() => {
		if (newType && graph.types.some((t) => t.id === newType)) typeId = newType;
	});

	const candidates = $derived.by(() => {
		const needle = q.trim().toLocaleLowerCase('fr');
		return graph.nodes
			.filter((n) => n.id !== fromId)
			.filter((n) => !needle || n.name.toLocaleLowerCase('fr').includes(needle))
			.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	});

	/** Problème qui empêche d'enregistrer (montré sous le bouton), ou null. */
	const issue = $derived.by(() => {
		if (!target || !fromId) return null;
		if (!typeId) return null;
		if (editing) {
			const [f, t] = reverse ? [editing.to, editing.from] : [editing.from, editing.to];
			return linkIssue(graph, f, t, typeId, editing.id);
		}
		if (fresh || !pick) return null;
		const [f, t] = reverse ? [pick, fromId] : [fromId, pick];
		return linkIssue(graph, f, t, typeId);
	});

	const otherName = $derived(fresh ? name.trim() || 'la nouvelle bulle' : (other?.name ?? '…'));

	async function save() {
		if (!target || !fromId) return;
		err = null;
		if (!typeId) {
			err = 'Choisis un type de lien';
			return;
		}
		if (issue) {
			err = issue;
			return;
		}
		busy = true;
		try {
			if (editing) {
				ondone(
					await api.updateLink(editing.id, {
						typeId,
						note,
						...(reverse && { swap: true })
					})
				);
				showToast({ title: 'Lien modifié' });
			} else if (fresh) {
				if (!name.trim()) {
					err = 'Donne un nom à la nouvelle bulle';
					busy = false;
					return;
				}
				const r = await api.addNode({
					node: {
						name: name.trim(),
						description: '',
						color: COLOR_KEYS[(graph.nodes.length * 3) % COLOR_KEYS.length]
					},
					link: { other: fromId, typeId, note, out: reverse }
				});
				ondone(r.graph);
				showToast({ title: `${name.trim()} ajouté·e et relié·e` });
			} else {
				if (!pick) {
					err = 'Choisis une bulle';
					busy = false;
					return;
				}
				const [from, to] = reverse ? [pick, fromId] : [fromId, pick];
				ondone(await api.addLink({ from, to, typeId, note }));
				showToast({ title: 'Lien ajouté' });
			}
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!editing) return;
		busy = true;
		try {
			const g = await api.removeLink(editing.id);
			confirmDel = false;
			onclose();
			ondone(g);
			showToast({ title: 'Lien retiré' });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!target} label="Lien" locked {onclose}>
	<h3 class="sheet-title">
		{editing ? 'Lien' : `Lien de ${me?.name ?? ''}`}
	</h3>
	{#if editing && other}
		<p class="sheet-note ls-pair"><b>{me?.name}</b> — <b>{other.name}</b></p>
	{:else}
		<div class="seg-2" role="radiogroup" aria-label="Avec qui ?">
			<button
				type="button"
				role="radio"
				aria-checked={!fresh}
				class:on={!fresh}
				disabled={graph.nodes.length <= 1}
				onclick={() => (fresh = false)}>Bulle existante</button
			>
			<button
				type="button"
				role="radio"
				aria-checked={fresh}
				class:on={fresh}
				onclick={() => (fresh = true)}>Nouvelle bulle</button
			>
		</div>
		{#if fresh}
			<label class="pf-label" for="ls-name">Nom de la nouvelle bulle</label>
			<input
				id="ls-name"
				class="text-input"
				maxlength="120"
				placeholder="Ex. Enguerrand de Marigny"
				bind:value={name}
			/>
		{:else}
			{#if graph.nodes.length > 7}
				<input
					class="text-input"
					placeholder="Chercher un nom"
					aria-label="Chercher une bulle"
					bind:value={q}
				/>
			{/if}
			<div class="pick-list ls-pick">
				{#each candidates as n (n.id)}
					<button
						type="button"
						class="pick-row"
						class:on={pick === n.id}
						onclick={() => (pick = n.id)}
					>
						<span class="pick-av rn-av" style:background={nodeColor(n)}
							>{bubbleInitials(n.name)}</span
						>
						<span class="pick-txt"><b>{n.name}</b></span>
						{#if pick === n.id}<Icon name="check" />{/if}
					</button>
				{:else}
					<p class="sheet-note">Aucun nom ne correspond.</p>
				{/each}
			</div>
		{/if}
	{/if}

	<span class="pf-label">Type de lien</span>
	{#if !graph.types.length}
		<p class="sheet-note">Crée d’abord un type (ex. Allié, Ennemi, Amant).</p>
	{/if}
	<div class="fam-chips">
		{#each graph.types as t (t.id)}
			<button
				type="button"
				class="fam-chip type-chip"
				class:on={typeId === t.id}
				onclick={() => (typeId = t.id)}
			>
				<LineSample color={t.color} style={t.style} arrow={t.arrow} width={26} />{t.name}
			</button>
		{/each}
		<button type="button" class="fam-chip dashed" onclick={onnewtype}
			><Icon name="plus" />Nouveau type</button
		>
	</div>

	{#if type && type.arrow === 'UN_SENS'}
		<span class="pf-label">Sens</span>
		<div class="seg-2 ls-dir" role="radiogroup" aria-label="Sens">
			<button
				type="button"
				role="radio"
				aria-checked={!reverse}
				class:on={!reverse}
				onclick={() => (reverse = false)}>{me?.name ?? ''} → {otherName}</button
			>
			<button
				type="button"
				role="radio"
				aria-checked={reverse}
				class:on={reverse}
				onclick={() => (reverse = true)}>{otherName} → {me?.name ?? ''}</button
			>
		</div>
	{/if}

	<label class="pf-label" for="ls-note">Note <small>(facultatif)</small></label>
	<input
		id="ls-note"
		class="text-input"
		maxlength="300"
		placeholder="Ex. depuis 1314, mariage arrangé"
		bind:value={note}
	/>
	{#if err || issue}<p class="inline-error" role="alert">{err ?? issue}</p>{/if}
	<div class="sheet-actions">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
		<button type="button" class="btn btn-primary ls-save" disabled={busy || !!issue} onclick={save}
			>{editing ? 'Enregistrer' : 'Relier'}</button
		>
	</div>
	{#if editing}
		<button type="button" class="btn-text danger pf-delete" onclick={() => (confirmDel = true)}
			>Retirer ce lien</button
		>
	{/if}
</Sheet>

<ConfirmSheet
	open={confirmDel}
	title="Retirer ce lien ?"
	text="Les deux bulles restent."
	confirmLabel="Retirer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = false)}
/>
