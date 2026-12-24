<script lang="ts">
	import { bubbleInitials, linksOf, nodeColor, type Graph } from '$lib/relations';
	import Icon from '../Icon.svelte';
	import Sheet from '../Sheet.svelte';
	import LineSample from './LineSample.svelte';

	/** Fiche d'une bulle : portrait, description, liens (type, sens, note). */
	type Props = {
		id: string | null;
		graph: Graph;
		onclose: () => void;
		ongo: (id: string) => void;
		onedit: (id: string) => void;
		onlink: (id: string) => void;
		oneditlink: (linkId: string) => void;
	};
	let { id, graph, onclose, ongo, onedit, onlink, oneditlink }: Props = $props();
	const n = $derived(id ? graph.nodes.find((x) => x.id === id) : undefined);
	const links = $derived(n ? linksOf(graph, n.id) : []);
	const ARROW = { none: '·', out: '→', in: '←', both: '↔' } as const;
</script>

<Sheet open={!!n} label={n?.name ?? 'Fiche'} {onclose}>
	{#if n}
		<div class="pi-head" style:--fam={nodeColor(n)}>
			<span class="pi-av rn-av" style:background={n.photo ? undefined : nodeColor(n)}>
				{#if n.photo}<img src={n.photo} alt="" />{:else}{bubbleInitials(n.name)}{/if}
			</span>
			<div class="pi-id">
				<h3 class="pi-name">{n.name}</h3>
				<p class="pi-line">
					{links.length ? `${links.length} lien${links.length > 1 ? 's' : ''}` : 'Aucun lien'}
				</p>
			</div>
		</div>
		{#if n.description}<p class="pi-desc">{n.description}</p>{/if}
		{#if links.length}
			<ul class="rl-list">
				{#each links as x (x.link.id)}
					<li>
						<LineSample color={x.type.color} style={x.type.style} arrow={x.type.arrow} width={30} />
						<div class="rl-txt">
							<span
								><b>{x.type.name}</b>
								<span class="rl-dir">{ARROW[x.dir]}</span>
								<button type="button" class="link-btn" onclick={() => ongo(x.other.id)}
									>{x.other.name}</button
								></span
							>
							{#if x.link.note}<small>{x.link.note}</small>{/if}
						</div>
						<button
							type="button"
							class="tag-act"
							aria-label="Modifier le lien avec {x.other.name}"
							onclick={() => oneditlink(x.link.id)}><Icon name="edit" /></button
						>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="sheet-note">Pas encore de lien. Relie-la à une autre bulle.</p>
		{/if}
		<div class="sheet-actions pi-actions">
			<button type="button" class="btn btn-secondary" onclick={() => onedit(n.id)}
				><Icon name="edit" />Modifier</button
			>
			<button type="button" class="btn btn-primary" onclick={() => onlink(n.id)}
				><Icon name="plus" />Ajouter un lien</button
			>
		</div>
	{/if}
</Sheet>
