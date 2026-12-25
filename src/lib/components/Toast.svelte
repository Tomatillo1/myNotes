<script lang="ts">
	import { toast, hideToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';

	/** Lit l'action AVANT de masquer le toast (sinon elle est déjà effacée). */
	function undo() {
		const run = toast.current?.action?.run;
		hideToast();
		run?.();
	}
</script>

{#if toast.current}
	{#key toast.current.id}
		<div
			class="toast"
			class:top={toast.current.top}
			class:error={toast.current.tone}
			role="status"
			aria-live="polite"
		>
			<span class="toast-ico"
				><Icon
					name={toast.current.tone === 'offline'
						? 'wifi-off'
						: toast.current.tone
							? 'warning'
							: 'check'}
				/></span
			>
			<span class="toast-txt"
				><b>{toast.current.title}</b>{#if toast.current.sub}<span>{toast.current.sub}</span
					>{/if}</span
			>
			{#if toast.current.action}
				<button type="button" onclick={undo}>{toast.current.action.label}</button>
			{/if}
		</div>
	{/key}
{/if}
