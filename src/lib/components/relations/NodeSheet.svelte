<script lang="ts">
	import { COLOR_KEYS } from '$lib/folders';
	import type { Graph } from '$lib/relations';
	import type { NodeFields, RelApi } from '$lib/relations-client';
	import { showToast } from '$lib/toast.svelte';
	import ColorPicker from '../ColorPicker.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import PhotoPicker from '../PhotoPicker.svelte';
	import Sheet from '../Sheet.svelte';

	/** Nouvelle bulle (sans lien) ou modification : nom, description, couleur, portrait. */
	type Props = {
		/** 'new' ou id de la bulle ; null = fermé */
		target: string | null;
		graph: Graph;
		api: RelApi;
		onclose: () => void;
		ondone: (g: Graph, focus: string | null) => void;
	};
	let { target, graph, api, onclose, ondone }: Props = $props();

	let f = $state<NodeFields>({ name: '', description: '', color: 'ardoise' });
	let photo = $state<string | null>(null);
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state(false);
	const editing = $derived(
		target && target !== 'new' ? graph.nodes.find((n) => n.id === target) : null
	);
	const nLinks = $derived(
		editing ? graph.links.filter((l) => l.from === editing.id || l.to === editing.id).length : 0
	);

	let openedFor: string | null = null;
	$effect(() => {
		if (target === openedFor) return;
		openedFor = target;
		err = null;
		if (!target) return;
		const n = graph.nodes.find((x) => x.id === target);
		f = n
			? { name: n.name, description: n.description, color: n.color }
			: {
					name: '',
					description: '',
					color: COLOR_KEYS[(graph.nodes.length * 3) % COLOR_KEYS.length]
				};
		photo = n?.photo ?? null;
	});

	async function save() {
		if (!f.name.trim()) {
			err = 'Donne un nom';
			return;
		}
		busy = true;
		err = null;
		try {
			if (editing) {
				ondone(await api.updateNode(editing.id, { ...f }), null);
				showToast({ title: 'Enregistré' });
			} else {
				const r = await api.addNode({ node: { ...f } });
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
			const g = await api.removeNode(editing.id);
			confirmDel = false;
			onclose();
			ondone(g, null);
			showToast({ title: 'Bulle supprimée', sub: name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!target} label="Bulle" locked {onclose}>
	<h3 class="sheet-title">{editing ? 'Modifier' : 'Nouvelle bulle'}</h3>
	<div class="person-form">
		<label class="pf-label" for="rn-name">Nom</label>
		<input
			id="rn-name"
			class="text-input"
			maxlength="120"
			placeholder="Ex. Guillaume de Nogaret, les Templiers"
			bind:value={f.name}
		/>
		<label class="pf-label" for="rn-desc">Description <small>(facultatif)</small></label>
		<textarea
			id="rn-desc"
			class="text-input pf-desc"
			maxlength="5000"
			placeholder="Qui est-ce ? Son rôle dans l’histoire"
			bind:value={f.description}
		></textarea>
		<span class="pf-label">Couleur de la bulle</span>
		<ColorPicker value={f.color} onchange={(c) => (f.color = c)} />
		<span class="pf-label">Portrait <small>(facultatif)</small></span>
		<div class="pf-photo">
			{#if photo}
				<img src={photo} alt="Portrait" />
				<button
					type="button"
					class="btn-text danger"
					onclick={() => ((photo = null), (f.imageId = null))}>Retirer</button
				>
			{/if}
			<PhotoPicker
				kind="PERSON"
				cameraLabel="Photo"
				galleryLabel="Galerie"
				onuploaded={(img) => {
					f.imageId = img.id;
					photo = img.url;
				}}
			/>
		</div>
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	</div>
	<div class="sheet-actions">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
		<button type="button" class="btn btn-primary rn-save" disabled={busy} onclick={save}
			>{editing ? 'Enregistrer' : 'Ajouter'}</button
		>
	</div>
	{#if editing}
		<button type="button" class="btn-text danger pf-delete" onclick={() => (confirmDel = true)}
			>Supprimer cette bulle</button
		>
	{/if}
</Sheet>

<ConfirmSheet
	open={confirmDel}
	title="Supprimer {editing?.name ?? ''} ?"
	text={nLinks
		? `Ses ${nLinks} lien${nLinks > 1 ? 's' : ''} seront retirés. Les autres bulles restent.`
		: 'Elle n’a aucun lien.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = false)}
/>
