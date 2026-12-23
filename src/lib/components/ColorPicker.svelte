<script lang="ts">
	import { COLOR_KEYS, USER_COLORS } from '$lib/folders';

	/** Choix d'une couleur parmi la palette commune (lisible en clair comme en sombre). */
	type Props = { value: string; onchange: (c: string) => void };
	let { value, onchange }: Props = $props();
</script>

<div class="swatches" role="radiogroup" aria-label="Couleur">
	{#each COLOR_KEYS as c (c)}
		<button
			type="button"
			class="swatch"
			class:on={value === c}
			style:background={USER_COLORS[c]}
			role="radio"
			aria-checked={value === c}
			aria-label="Couleur {c}"
			onclick={() => onchange(c)}
		></button>
	{/each}
</div>
