<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { colorHex } from '$lib/folders';
	import { plural } from '$lib/text';
	import { showToast } from '$lib/toast.svelte';
	import { daysLeft, TRASH_DAYS, type TrashItem } from '$lib/trash';
	import { emptyAll, eraseItem, restore } from '$lib/trash-client';
	import ConfirmSheet from '$lib/components/ConfirmSheet.svelte';
	import DocIcon from '$lib/components/DocIcon.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let busy = $state(false);
	let target = $state<TrashItem | null>(null);
	let emptying = $state(false);

	const sub = (x: TrashItem) =>
		x.kind === 'dossier'
			? `Dossier${x.documents ? ` et ${plural(x.documents, 'document')}` : ' vide'}`
			: `Dans « ${x.folderName} »`;

	async function act(fn: () => Promise<unknown>, title: string, detail?: string) {
		if (busy) return;
		busy = true;
		try {
			await fn();
			target = null;
			emptying = false;
			await invalidateAll();
			showToast({ title, sub: detail });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Corbeille · myNotes</title></svelte:head>

<Topbar title="Corbeille" back={resolve('/')} />
<main class="content trash-page">
	{#if data.items.length}
		<p class="trash-note">
			Ce que tu supprimes reste ici {TRASH_DAYS} jours, puis s’efface pour de bon.
		</p>
		<div class="list-bar">
			<span>{plural(data.items.length, 'élément')}</span>
			<button type="button" class="trash-empty" onclick={() => (emptying = true)}
				>Vider la corbeille</button
			>
		</div>
		<div class="doc-rows">
			{#each data.items as x (x.id)}
				<div class="doc-row trash-row">
					{#if x.kind === 'document'}
						<DocIcon type={x.docType!} size={40} />
					{:else}
						<span class="sp-ico" style:background={colorHex(x.color)}><Icon name="folder" /></span>
					{/if}
					<span class="fr-text"
						><b>{x.title}</b><small>{sub(x)}</small><small
							>Encore {plural(daysLeft(x.deletedAt), 'jour')}</small
						></span
					>
					<button
						type="button"
						class="trash-back"
						disabled={busy}
						aria-label="Remettre {x.title}"
						onclick={() =>
							act(
								() => restore(x),
								x.kind === 'dossier' ? 'Dossier remis' : 'Document remis',
								x.title
							)}>Remettre</button
					>
					<button
						type="button"
						class="doc-more"
						aria-label="Effacer {x.title} pour de bon"
						onclick={() => (target = x)}><Icon name="trash" /></button
					>
				</div>
			{/each}
		</div>
	{:else}
		<p class="sp-empty">
			La corbeille est vide. Ce que tu supprimes reste ici {TRASH_DAYS} jours.
		</p>
	{/if}
</main>

<ConfirmSheet
	open={!!target}
	title="Effacer « {target?.title ?? ''} » pour de bon ?"
	text={target?.documents
		? `Le dossier et ses ${plural(target.documents, 'document')} ne pourront plus être récupérés.`
		: 'Tu ne pourras plus le récupérer.'}
	confirmLabel="Effacer"
	{busy}
	onconfirm={() => {
		const t = target!;
		act(() => eraseItem(t.id), 'Effacé pour de bon', t.title);
	}}
	onclose={() => (target = null)}
/>
<ConfirmSheet
	open={emptying}
	title="Vider la corbeille ?"
	text="Tout ce qu’elle contient sera effacé pour de bon."
	confirmLabel="Tout effacer"
	{busy}
	onconfirm={() => act(emptyAll, 'Corbeille vidée')}
	onclose={() => (emptying = false)}
/>
