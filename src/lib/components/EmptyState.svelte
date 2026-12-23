<script lang="ts">
	import Icon from './Icon.svelte';

	type Props = {
		title: string;
		text: string;
		cta?: { label: string; href: string };
		icon?: string;
	};
	let { title, text, cta, icon = 'books' }: Props = $props();
</script>

<div class="empty">
	<div class="big-icon"><Icon name={icon} /></div>
	<h3>{title}</h3>
	<p>{text}</p>
	{#if cta}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- l’appelant passe un href résolu -->
		<a class="btn btn-primary" href={cta.href}>{cta.label}</a>
	{/if}
</div>
