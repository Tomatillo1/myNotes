<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { FolderSummary } from '$lib/folders';
	import { deleteFolder } from '$lib/folders-client';
	import { plural } from '$lib/text';
	import { showToast } from '$lib/toast.svelte';
	import { restore } from '$lib/trash-client';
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
			if (home) await goto(resolve('/'), { replaceState: true });
			else await invalidateAll();
			showToast({
				title: 'Dossier dans la corbeille',
				sub: f.name,
				action: {
					label: 'Annuler',
					run: async () => {
						try {
							await restore({ kind: 'dossier', id: f.id });
							await invalidateAll();
							showToast({ title: 'Dossier remis', sub: f.name });
						} catch (x) {
							showToast({ tone: 'error', title: (x as Error).message });
						}
					}
				}
			});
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
		? `Le dossier et ses ${plural(confirm.documents, 'document')} iront dans la corbeille pendant 30 jours.`
		: 'Il ira dans la corbeille pendant 30 jours. Il ne contient aucun document.'}
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirm = null)}
/>
