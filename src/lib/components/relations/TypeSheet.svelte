<script lang="ts">
	import { COLOR_KEYS } from '$lib/folders';
	import { ARROWS, STYLES, type Graph } from '$lib/relations';
	import type { RelApi, TypeFields } from '$lib/relations-client';
	import { showToast } from '$lib/toast.svelte';
	import ColorPicker from '../ColorPicker.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import Sheet from '../Sheet.svelte';
	import LineSample from './LineSample.svelte';

	/** Type de lien (maquette « Type de lien ») : nom, couleur, trait, sens, aperçu, supprimer. */
	type Props = {
		/** 'new' = nouveau type ; sinon id du type à modifier ; null = fermé */
		target: string | null;
		graph: Graph;
		api: RelApi;
		onclose: () => void;
		/** Dessin à jour + id du type (nouveau ou modifié), null s'il a été supprimé */
		ondone: (g: Graph, id: string | null) => void;
	};
	let { target, graph, api, onclose, ondone }: Props = $props();

	let f = $state<TypeFields>({ name: '', color: 'bleu', style: 'PLEIN', arrow: 'AUCUNE' });
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state(false);
	const editing = $derived(
		target && target !== 'new' ? graph.types.find((t) => t.id === target) : null
	);
	const count = $derived(editing ? graph.links.filter((l) => l.typeId === editing.id).length : 0);

	let openedFor: string | null = null;
	$effect(() => {
		if (target === openedFor) return;
		openedFor = target;
		err = null;
		if (!target) return;
		const t = graph.types.find((x) => x.id === target);
		f = t
			? { name: t.name, color: t.color, style: t.style, arrow: t.arrow }
			: {
					name: '',
					color: COLOR_KEYS[graph.types.length % COLOR_KEYS.length],
					style: 'PLEIN',
					arrow: 'AUCUNE'
				};
	});

	async function save() {
		if (!f.name.trim()) {
			err = 'Donne un nom au type (ex. Allié)';
			return;
		}
		busy = true;
		err = null;
		try {
			if (editing) {
				ondone(await api.updateType(editing.id, { ...f }), editing.id);
			} else {
				const r = await api.addType({ ...f });
				ondone(r.graph, r.id);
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
			const name = editing.name;
			const g = await api.removeType(editing.id);
			confirmDel = false;
			onclose();
			ondone(g, null);
			showToast({ title: 'Type supprimé', sub: name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!target} label="Type de lien" locked {onclose}>
	<h3 class="sheet-title">{editing ? 'Type de lien' : 'Nouveau type de lien'}</h3>
	<div class="person-form">
		<label class="pf-label" for="tt-name">Nom</label>
		<input
			id="tt-name"
			class="text-input"
			maxlength="40"
			placeholder="Ex. Allié, Ennemi, Amant…"
			bind:value={f.name}
		/>
		<span class="pf-label">Couleur</span>
		<ColorPicker value={f.color} onchange={(c) => (f.color = c)} />
		<span class="pf-label">Trait</span>
		<div class="tt-grid four" role="radiogroup" aria-label="Trait">
			{#each STYLES as s (s.key)}
				<button
					type="button"
					role="radio"
					aria-checked={f.style === s.key}
					class="tt-opt"
					class:on={f.style === s.key}
					onclick={() => (f.style = s.key)}
				>
					<LineSample color={f.color} style={s.key} width={46} />
					<span>{s.label}</span>
				</button>
			{/each}
		</div>
		<span class="pf-label">Sens</span>
		<div class="tt-grid three" role="radiogroup" aria-label="Sens">
			{#each ARROWS as a (a.key)}
				<button
					type="button"
					role="radio"
					aria-checked={f.arrow === a.key}
					class="tt-opt"
					class:on={f.arrow === a.key}
					onclick={() => (f.arrow = a.key)}
				>
					<LineSample color={f.color} style={f.style} arrow={a.key} width={46} />
					<span>{a.label}</span>
				</button>
			{/each}
		</div>
		<div class="tt-preview">
			<LineSample color={f.color} style={f.style} arrow={f.arrow} width={48} />
			<span>Aperçu dans la légende : <b>{f.name.trim() || '…'}</b></span>
		</div>
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	</div>
	<div class="sheet-actions">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
		<button type="button" class="btn btn-primary tt-save" disabled={busy} onclick={save}
			>{editing ? 'Enregistrer' : 'Créer'}</button
		>
	</div>
	{#if editing}
		<button
			type="button"
			class="btn btn-danger-outline tt-delete"
			onclick={() => (confirmDel = true)}>Supprimer ce type</button
		>
	{/if}
</Sheet>

<ConfirmSheet
	open={confirmDel}
	title="Supprimer le type « {editing?.name ?? ''} » ?"
	text={count
		? `${count} lien${count > 1 ? 's' : ''} de ce type ser${count > 1 ? 'ont' : 'a'} retiré${count > 1 ? 's' : ''}. Les bulles restent.`
		: 'Aucun lien n’utilise ce type.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = false)}
/>
