<script lang="ts">
	import { colorHex } from '$lib/folders';
	import { DASH, type LinkArrow, type LinkStyle } from '$lib/relations';

	/** Petit échantillon de trait (légende, listes, choix du type). */
	type Props = { color: string; style: LinkStyle; arrow?: LinkArrow; width?: number };
	let { color, style, arrow = 'AUCUNE', width = 40 }: Props = $props();
	const c = $derived(colorHex(color));
	const x0 = $derived(arrow === 'DEUX_SENS' ? 7 : 2);
	const x1 = $derived(arrow === 'AUCUNE' ? width - 2 : width - 7);
</script>

<svg class="line-sample" viewBox="0 0 {width} 12" {width} height="12" aria-hidden="true">
	{#if style === 'DOUBLE'}
		<line x1={x0} y1="4" x2={x1} y2="4" stroke={c} stroke-width="1.6" />
		<line x1={x0} y1="8" x2={x1} y2="8" stroke={c} stroke-width="1.6" />
	{:else}
		<line
			x1={x0}
			y1="6"
			x2={x1}
			y2="6"
			stroke={c}
			stroke-width={style === 'POINTILLES' ? 2.6 : 2.2}
			stroke-dasharray={DASH[style]}
			stroke-linecap={style === 'POINTILLES' ? 'round' : 'butt'}
		/>
	{/if}
	{#if arrow !== 'AUCUNE'}
		<path d="M{width - 8} 2 L{width - 1} 6 L{width - 8} 10 Z" fill={c} />
	{/if}
	{#if arrow === 'DEUX_SENS'}
		<path d="M8 2 L1 6 L8 10 Z" fill={c} />
	{/if}
</svg>
