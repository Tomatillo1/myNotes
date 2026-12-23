<script lang="ts">
	/** Icône Phosphor du sprite (IconSprite.svelte). `fill` = variante pleine (état actif). */
	type Props = { name: string; fill?: boolean; class?: string };
	let { name, fill = false, class: cls = '' }: Props = $props();
</script>

<svg class="ico {cls}" aria-hidden="true"><use href="#i-{name}{fill ? '-fill' : ''}" /></svg>
