<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { DocSummary } from '$lib/documents';
	import { deleteDocWithUndo, patchDoc } from '$lib/documents-client';
	import { showToast } from '$lib/toast.svelte';
	import DocIcon from './DocIcon.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/**
	 * Menu d'un document (••• ou appui long) : Renommer, Déplacer vers un autre dossier,
	 * Supprimer (toast « Annuler » 5 s, sans confirmation).
	 */
	type Props = {
		doc: Pick<DocSummary, 'id' | 'title' | 'type'> | null;
		folderId: string;
		folders: { id: string; name: string }[];
		onclose: () => void;
		/** Depuis la page du document : retour au dossier après suppression / déplacement. */
		onpage?: boolean;
		onrenamed?: (title: string) => void;
	};
	let { doc, folderId, folders, onclose, onpage = false, onrenamed }: Props = $props();

	let mode = $state<'menu' | 'rename' | 'move' | null>(null);
	let target = $state<Pick<DocSummary, 'id' | 'title' | 'type'> | null>(null);
	let title = $state('');
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (doc) {
			target = doc;
			mode = 'menu';
		}
	});
	function close() {
		mode = null;
		err = null;
		onclose();
	}
	const others = $derived(folders.filter((f) => f.id !== folderId));

	async function rename(e: SubmitEvent) {
		e.preventDefault();
		if (!target) return;
		busy = true;
		try {
			const t = title.trim() || 'Sans titre';
			await patchDoc(target.id, { title: t });
			onrenamed?.(t);
			await invalidateAll();
			close();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function move(to: { id: string; name: string }) {
		if (!target) return;
		busy = true;
		try {
			await patchDoc(target.id, { folderId: to.id });
			const t = target;
			close();
			if (onpage)
				await goto(resolve(`/dossiers/${to.id}/${t.id}`), {
					replaceState: true
				});
			else await invalidateAll();
			showToast({ title: 'Document déplacé', sub: `Dans « ${to.name} »` });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!target) return;
		const t = target;
		close();
		try {
			await deleteDocWithUndo(
				t,
				onpage ? () => goto(resolve(`/dossiers/${folderId}`), { replaceState: true }) : undefined
			);
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		}
	}
</script>

<Sheet open={mode === 'menu'} label="Document {target?.title ?? ''}" onclose={close}>
	{#if target}
		<div class="doc-menu-head">
			<DocIcon type={target.type} size={36} /><b>{target.title}</b>
		</div>
	{/if}
	<div class="option-list">
		<button
			type="button"
			onclick={() => {
				title = target?.title === 'Sans titre' ? '' : (target?.title ?? '');
				mode = 'rename';
			}}><Icon name="edit" />Renommer</button
		>
		<button type="button" onclick={() => (mode = 'move')} disabled={!others.length}
			><Icon name="folder-move" />Déplacer vers un autre dossier</button
		>
		<button type="button" class="danger" onclick={remove}><Icon name="trash" />Supprimer</button>
	</div>
</Sheet>

<Sheet open={mode === 'rename'} label="Renommer" onclose={close}>
	<form onsubmit={rename} novalidate>
		<h3 class="sheet-title">Renommer</h3>
		<input
			class="text-input"
			bind:value={title}
			maxlength={120}
			placeholder="Sans titre"
			aria-label="Titre du document"
		/>
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
		<button class="btn btn-primary ff-submit" type="submit" disabled={busy}>Enregistrer</button>
	</form>
</Sheet>

<Sheet open={mode === 'move'} label="Déplacer vers…" onclose={close}>
	<h3 class="sheet-title">Déplacer vers…</h3>
	<div class="option-list">
		{#each others as f (f.id)}
			<button type="button" disabled={busy} onclick={() => move(f)}
				><Icon name="folder" />{f.name}</button
			>
		{/each}
	</div>
</Sheet>
