<script lang="ts" module>
	import type { RelKind as K } from '$lib/tree';
	export type PersonTarget =
		| { mode: 'first' }
		| { mode: 'rel'; kind: K; of: string; gender: 'M' | 'F' }
		| { mode: 'edit'; id: string };
</script>

<script lang="ts">
	import { COLOR_KEYS, colorHex } from '$lib/folders';
	import { showToast } from '$lib/toast.svelte';
	import type { PersonFields, TreeApi } from '$lib/tree-client';
	import {
		initials,
		lifespan,
		linkProblem,
		type RelKind,
		type Tree,
		type TreePerson
	} from '$lib/tree';
	import ColorPicker from '../ColorPicker.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import Icon from '../Icon.svelte';
	import PhotoPicker from '../PhotoPicker.svelte';
	import Sheet from '../Sheet.svelte';

	/**
	 * Nouvelle personne (première de l'arbre, ou proche d'une personne) ou modification.
	 * Proche : « Nouvelle personne » ou « Déjà dans l'arbre » (mariage entre cousins…).
	 * Ne se ferme qu'avec la croix ou les boutons (saisie à ne pas perdre).
	 */
	type Props = {
		target: PersonTarget | null;
		tree: Tree;
		api: TreeApi;
		onclose: () => void;
		/** Arbre à jour + personne à mettre au centre (null : ne pas bouger) */
		ondone: (tree: Tree, focus: string | null) => void;
	};
	let { target, tree, api, onclose, ondone }: Props = $props();

	const REL_LABEL = {
		parent: { M: 'Père', F: 'Mère' },
		child: { M: 'Fils', F: 'Fille' },
		spouse: { M: 'Époux', F: 'Épouse' }
	} as const;

	let f = $state<PersonFields>(blank('M'));
	let photo = $state<string | null>(null);
	let existing = $state(false);
	let pick = $state<string | null>(null);
	let q = $state('');
	let otherParent = $state<string | null>(null);
	let newFam = $state<{ name: string; color: string } | null>(null);
	let busy = $state(false);
	let err = $state<string | null>(null);
	let confirmDel = $state(false);

	function blank(gender: 'M' | 'F'): PersonFields {
		return { name: '', gender, title: '', born: '', died: '', description: '', familyId: null };
	}

	const of = $derived(target?.mode === 'rel' ? tree.people.find((p) => p.id === target.of) : null);
	const editing = $derived(
		target?.mode === 'edit' ? (tree.people.find((p) => p.id === target.id) ?? null) : null
	);
	const heading = $derived.by(() => {
		if (!target) return '';
		if (target.mode === 'first') return 'Première personne';
		if (target.mode === 'edit') return 'Modifier';
		return `${REL_LABEL[target.kind][f.gender]} de ${of?.name ?? ''}`;
	});

	// Ouverture : formulaire rempli (modification) ou vide (sexe proposé selon le lien choisi)
	let openedFor: PersonTarget | null = null;
	$effect(() => {
		if (target === openedFor) return;
		openedFor = target;
		err = null;
		existing = false;
		pick = null;
		q = '';
		newFam = null;
		if (!target) return;
		if (target.mode === 'edit') {
			const p = tree.people.find((x) => x.id === target.id);
			if (!p) return;
			f = {
				name: p.name,
				gender: p.gender,
				title: p.title,
				born: p.born,
				died: p.died,
				description: p.description,
				familyId: p.familyId
			};
			photo = p.photo;
		} else {
			f = blank(target.mode === 'rel' ? target.gender : 'M');
			// Un enfant ou un parent hérite de la famille de la personne (modifiable)
			const src = target.mode === 'rel' ? tree.people.find((x) => x.id === target.of) : null;
			if (src && target.mode === 'rel' && target.kind !== 'spouse') f.familyId = src.familyId;
			photo = null;
			const sp = src?.spouses ?? [];
			otherParent =
				target.mode === 'rel' && target.kind === 'child' && sp.length === 1 ? sp[0] : null;
		}
	});

	/** Personnes déjà dans l'arbre qu'on peut relier (avec la raison sinon). */
	const candidates = $derived.by(() => {
		if (target?.mode !== 'rel') return [];
		const t = target;
		const needle = q.trim().toLocaleLowerCase('fr');
		return tree.people
			.filter((p) => p.id !== t.of)
			.filter((p) => !needle || p.name.toLocaleLowerCase('fr').includes(needle))
			.map((p) => ({ p, why: linkProblem(tree, t.kind, t.of, p.id) }))
			.sort((a, b) => Number(!!a.why) - Number(!!b.why) || a.p.name.localeCompare(b.p.name, 'fr'));
	});
	function famColor(p: { familyId: string | null }) {
		const fam = tree.families.find((x) => x.id === p.familyId);
		return fam ? colorHex(fam.color) : 'var(--tree-none)';
	}
	const spousesOfOf = $derived(
		(of?.spouses ?? [])
			.map((id) => tree.people.find((p) => p.id === id))
			.filter((p): p is TreePerson => !!p)
	);

	async function createFamily() {
		if (!newFam || !newFam.name.trim()) return;
		busy = true;
		try {
			const r = await api.addFamily(newFam.name.trim(), newFam.color);
			ondone(r.tree, null);
			f.familyId = r.id;
			newFam = null;
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function save() {
		if (!target) return;
		err = null;
		if (existing) {
			if (!pick || target.mode !== 'rel') {
				err = 'Choisis une personne';
				return;
			}
		} else if (!f.name.trim()) {
			err = 'Donne un nom';
			return;
		}
		busy = true;
		try {
			if (target.mode === 'edit') {
				const t = await api.update(target.id, { ...f });
				ondone(t, null);
				showToast({ title: 'Enregistré' });
			} else if (target.mode === 'first') {
				const r = await api.add({ person: { ...f } });
				ondone(r.tree, r.id);
			} else if (existing) {
				const r = await api.add({ existingId: pick!, rel: { kind: target.kind, of: target.of } });
				ondone(r.tree, null);
				showToast({ title: 'Lien ajouté' });
			} else {
				const r = await api.add({
					person: { ...f },
					rel: {
						kind: target.kind,
						of: target.of,
						otherParentId: target.kind === 'child' ? otherParent : undefined
					}
				});
				ondone(r.tree, null);
				showToast({ title: `${f.name.trim()} ajouté${f.gender === 'F' ? 'e' : ''}` });
			}
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	/** Liens de la personne modifiée, retirables un par un (erreur de saisie). */
	const links = $derived.by(() => {
		if (!editing) return [];
		const by = (id: string) => tree.people.find((p) => p.id === id);
		const out: { kind: RelKind; other: TreePerson; label: string }[] = [];
		for (const id of editing.parents) {
			const o = by(id);
			if (o) out.push({ kind: 'parent', other: o, label: REL_LABEL.parent[o.gender] });
		}
		for (const id of editing.spouses) {
			const o = by(id);
			if (o) out.push({ kind: 'spouse', other: o, label: REL_LABEL.spouse[o.gender] });
		}
		for (const id of editing.children) {
			const o = by(id);
			if (o) out.push({ kind: 'child', other: o, label: REL_LABEL.child[o.gender] });
		}
		return out;
	});

	async function unlink(kind: RelKind, other: TreePerson) {
		if (!editing) return;
		busy = true;
		try {
			ondone(await api.unlink(kind, editing.id, other.id), null);
			showToast({ title: 'Lien retiré', sub: other.name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!editing) return;
		busy = true;
		try {
			const name = editing.name;
			const t = await api.remove(editing.id);
			confirmDel = false;
			onclose();
			ondone(t, null);
			showToast({ title: 'Personne supprimée', sub: name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!target} label={heading || 'Personne'} locked {onclose}>
	<h3 class="sheet-title">{heading}</h3>

	{#if target?.mode === 'rel'}
		<div class="seg-2" role="radiogroup" aria-label="Qui ?">
			<button
				type="button"
				role="radio"
				aria-checked={!existing}
				class:on={!existing}
				onclick={() => (existing = false)}>Nouvelle personne</button
			>
			<button
				type="button"
				role="radio"
				aria-checked={existing}
				class:on={existing}
				onclick={() => (existing = true)}>Déjà dans l’arbre</button
			>
		</div>
	{/if}

	{#if existing && target?.mode === 'rel'}
		<input
			class="text-input"
			placeholder="Chercher un nom"
			aria-label="Chercher une personne"
			bind:value={q}
		/>
		<div class="pick-list">
			{#each candidates as c (c.p.id)}
				<button
					type="button"
					class="pick-row"
					class:on={pick === c.p.id}
					disabled={!!c.why}
					onclick={() => (pick = c.p.id)}
				>
					<span class="pick-av" style:--fam={famColor(c.p)}>{initials(c.p.name)}</span>
					<span class="pick-txt"
						><b>{c.p.name}</b><small>{c.why ?? (c.p.title || lifespan(c.p))}</small></span
					>
					{#if pick === c.p.id}<Icon name="check" />{/if}
				</button>
			{:else}
				<p class="sheet-note">Personne d’autre dans l’arbre.</p>
			{/each}
		</div>
	{:else}
		<div class="person-form">
			<label class="pf-label" for="pf-name">Nom</label>
			<input
				id="pf-name"
				class="text-input"
				maxlength="120"
				placeholder="Ex. Louis X le Hutin"
				bind:value={f.name}
			/>
			<div class="seg-2" role="radiogroup" aria-label="Sexe">
				<button
					type="button"
					role="radio"
					aria-checked={f.gender === 'M'}
					class:on={f.gender === 'M'}
					onclick={() => (f.gender = 'M')}>Homme</button
				>
				<button
					type="button"
					role="radio"
					aria-checked={f.gender === 'F'}
					class:on={f.gender === 'F'}
					onclick={() => (f.gender = 'F')}>Femme</button
				>
			</div>
			<label class="pf-label" for="pf-title">Titre <small>(facultatif)</small></label>
			<input
				id="pf-title"
				class="text-input"
				maxlength="120"
				placeholder="Ex. roi de France"
				bind:value={f.title}
			/>
			<div class="pf-dates">
				<div>
					<label class="pf-label" for="pf-born">Naissance</label>
					<input
						id="pf-born"
						class="text-input"
						maxlength="60"
						placeholder="Ex. vers 1290"
						bind:value={f.born}
					/>
				</div>
				<div>
					<label class="pf-label" for="pf-died">Mort</label>
					<input
						id="pf-died"
						class="text-input"
						maxlength="60"
						placeholder="Ex. 1316"
						bind:value={f.died}
					/>
				</div>
			</div>

			{#if target?.mode === 'rel' && target.kind === 'child' && spousesOfOf.length}
				<span class="pf-label">Autre parent</span>
				<div class="fam-chips">
					{#each spousesOfOf as s (s.id)}
						<button
							type="button"
							class="fam-chip"
							class:on={otherParent === s.id}
							onclick={() => (otherParent = s.id)}>{s.name}</button
						>
					{/each}
					<button
						type="button"
						class="fam-chip"
						class:on={otherParent === null}
						onclick={() => (otherParent = null)}>Inconnu</button
					>
				</div>
			{/if}

			<span class="pf-label">Famille</span>
			<div class="fam-chips">
				<button
					type="button"
					class="fam-chip"
					class:on={!f.familyId}
					onclick={() => (f.familyId = null)}>Aucune</button
				>
				{#each tree.families as fam (fam.id)}
					<button
						type="button"
						class="fam-chip"
						class:on={f.familyId === fam.id}
						onclick={() => (f.familyId = fam.id)}
						><i style:background={colorHex(fam.color)}></i>{fam.name}</button
					>
				{/each}
				{#if !newFam}
					<button
						type="button"
						class="fam-chip dashed"
						onclick={() =>
							(newFam = { name: '', color: COLOR_KEYS[tree.families.length % COLOR_KEYS.length] })}
						><Icon name="plus" />Nouvelle</button
					>
				{/if}
			</div>
			{#if newFam}
				<div class="tag-edit">
					<input
						class="text-input"
						maxlength="60"
						placeholder="Nom de la famille (ex. Capétiens)"
						aria-label="Nom de la famille"
						bind:value={newFam.name}
					/>
					<ColorPicker value={newFam.color} onchange={(c) => newFam && (newFam.color = c)} />
					<div class="tag-edit-actions">
						<button type="button" class="btn btn-ghost" onclick={() => (newFam = null)}
							>Annuler</button
						>
						<button
							type="button"
							class="btn btn-primary"
							disabled={busy || !newFam.name.trim()}
							onclick={createFamily}>Créer</button
						>
					</div>
				</div>
			{/if}

			<label class="pf-label" for="pf-desc">Description <small>(facultatif)</small></label>
			<textarea
				id="pf-desc"
				class="text-input pf-desc"
				rows="3"
				maxlength="5000"
				placeholder="Ce qu’il faut retenir…"
				bind:value={f.description}
			></textarea>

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

			{#if editing && links.length}
				<span class="pf-label">Liens</span>
				<div class="pf-links">
					{#each links as l (l.kind + l.other.id)}
						<div class="pf-link">
							<span><small>{l.label}</small> {l.other.name}</span>
							<button
								type="button"
								class="tag-act danger"
								aria-label="Retirer le lien avec {l.other.name}"
								disabled={busy}
								onclick={() => unlink(l.kind, l.other)}><Icon name="x" /></button
							>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	<div class="sheet-actions">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
		<button type="button" class="btn btn-primary pf-save" disabled={busy} onclick={save}>
			{target?.mode === 'edit' ? 'Enregistrer' : existing ? 'Relier' : 'Ajouter'}
		</button>
	</div>
	{#if editing}
		<button type="button" class="btn-text danger pf-delete" onclick={() => (confirmDel = true)}
			>Supprimer cette personne</button
		>
	{/if}
</Sheet>

<ConfirmSheet
	open={confirmDel}
	title="Supprimer {editing?.name ?? ''} ?"
	text="Ses liens (parents, époux, enfants) seront retirés. Les autres personnes restent."
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = false)}
/>
