<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { FolderSummary } from '$lib/folders';
	import { deleteFolder } from '$lib/folders-client';
	import { plural } from '$lib/text';
	import { showToast } from '$lib/toast.svelte';
	import ConfirmSheet from './ConfirmSheet.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/**
	 * Menu d'un dossier (••• ou appui long) : Modifier, Supprimer (avec confirmation qui dit
	 * combien de documents partent avec). `onedit` ouvre la feuille de modification.
	 */
	type Props = {
		folder: FolderSummary | null;
		onclose: () => void;
		onedit: (f: FolderSummary) => void;
		/** Après suppression : retour à l'accueil (depuis la page du dossier). */
		home?: boolean;
	};
	let { folder, onclose, onedit, home = false }: Props = $props();
	let confirm = $state<FolderSummary | null>(null);
	let busy = $state(false);

	async function remove() {
		const f = confirm;
		if (!f) return;
		busy = true;
		try {
			await deleteFolder(f.id);
			confirm = null;
			showToast({ title: 'Dossier supprimé', sub: f.name });
			if (home) await goto(resolve('/'), { replaceState: true });
			else await invalidateAll();
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!folder} label="Dossier {folder?.name ?? ''}" {onclose}>
	<h3 class="sheet-title">{folder?.name}</h3>
	<div class="option-list">
		<button
			type="button"
			onclick={() => {
				const f = folder!;
				onclose();
				onedit(f);
			}}><Icon name="edit" />Modifier le dossier</button
		>
		<button
			type="button"
			class="danger"
			onclick={() => {
				confirm = folder;
				onclose();
			}}><Icon name="trash" />Supprimer le dossier</button
		>
	</div>
</Sheet>

<ConfirmSheet
	open={!!confirm}
	title="Supprimer « {confirm?.name} » ?"
	text={confirm?.documents
		? `Le dossier et ses ${plural(confirm.documents, 'document')} seront supprimés.`
		: 'Le dossier sera supprimé. Il ne contient aucun document.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirm = null)}
/>
