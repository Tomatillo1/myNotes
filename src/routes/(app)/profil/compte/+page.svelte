<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { showToast } from '$lib/toast.svelte';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PasswordRules from '$lib/components/PasswordRules.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let username = $state('');
	let email = $state('');
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirm = $state('');
	let pwdOpen = $state(false);
	let sheet = $state<'save' | null>(null);
	let busy = $state(false);
	let profileForm: HTMLFormElement | undefined = $state();

	function resetFields() {
		username = data.user.username;
		email = data.user.email;
		currentPassword = newPassword = confirm = '';
	}
	$effect(() => {
		// Réinitialise quand les données serveur changent (après enregistrement)
		void data.user.username;
		void data.user.email;
		resetFields();
	});
	$effect(() => {
		if (form?.scope === 'update' && 'values' in form && form.values) {
			username = form.values.username;
			email = form.values.email;
			if (form.errors?.currentPassword || form.errors?.newPassword || form.errors?.confirm)
				pwdOpen = true;
		}
	});

	const errors = $derived<Record<string, string>>(
		form?.scope === 'update' && 'errors' in form ? (form.errors ?? {}) : {}
	);
	const usernameDirty = $derived(username.trim() !== data.user.username);
	const emailDirty = $derived(email.trim().toLowerCase() !== data.user.email);
	const pwdDirty = $derived(newPassword !== '');
	const dirty = $derived(usernameDirty || emailDirty || pwdDirty);

	// Arrivée depuis Profil › Mot de passe : la partie mot de passe est déjà ouverte
	$effect(() => {
		if (page.url.searchParams.get('mdp') === '1') untrack(() => (pwdOpen = true));
	});
</script>

<svelte:head><title>Compte · myNotes</title></svelte:head>

<Topbar title="Compte" back={resolve('/profil')} />
<main class="content">
	<form
		bind:this={profileForm}
		method="POST"
		action="?/update"
		novalidate
		onsubmit={(e) => {
			if (sheet !== 'save') {
				e.preventDefault();
				if (dirty) sheet = 'save';
			}
		}}
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				sheet = null;
				if (result.type === 'success') {
					showToast({ title: 'Modifications enregistrées' });
					pwdOpen = false;
				}
				await update({ reset: false });
			};
		}}
	>
		{#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
		<div class="section-title" style="margin-top:8px">Pseudo et email</div>
		<Field
			label="Pseudo"
			name="username"
			icon="user"
			autocomplete="username"
			maxlength={20}
			bind:value={username}
			dirty={usernameDirty}
			error={errors.username}
		/>
		<Field
			label="Email"
			name="email"
			icon="mail"
			type="email"
			autocomplete="email"
			bind:value={email}
			dirty={emailDirty}
			error={errors.email}
		/>
		{#if emailDirty && !pwdOpen}
			<Field
				label="Mot de passe actuel (requis pour changer d’email)"
				name="currentPassword"
				icon="lock"
				type="password"
				autocomplete="current-password"
				reveal
				bind:value={currentPassword}
				error={errors.currentPassword}
			/>
		{/if}

		<div class="section-title">Mot de passe</div>
		<details class="pwd" bind:open={pwdOpen}>
			<summary><Icon name="lock" />Changer le mot de passe<Icon name="chev" class="chev" /></summary
			>
			<div class="pwd-body">
				{#if pwdOpen}
					<Field
						label="Mot de passe actuel"
						name="currentPassword"
						icon="lock"
						type="password"
						autocomplete="current-password"
						reveal
						bind:value={currentPassword}
						error={errors.currentPassword}
					/>
					<Field
						label="Nouveau mot de passe"
						name="newPassword"
						icon="lock"
						type="password"
						autocomplete="new-password"
						reveal
						bind:value={newPassword}
						error={errors.newPassword}
					/>
					<Field
						label="Confirmer"
						name="confirm"
						icon="lock"
						type="password"
						autocomplete="new-password"
						bind:value={confirm}
						error={errors.confirm}
					/>
					{#if newPassword}<PasswordRules password={newPassword} />{/if}
				{/if}
			</div>
		</details>
		<button class="btn btn-primary" type="submit" disabled={!dirty || busy}
			><Icon name="check" />Enregistrer les modifications</button
		>
	</form>
</main>

<!-- Récapitulatif avant enregistrement -->
<Sheet
	open={sheet === 'save'}
	label="Enregistrer les modifications ?"
	onclose={() => (sheet = null)}
	confirm
>
	<div class="big-icon"><Icon name="edit" /></div>
	<h3>Enregistrer les modifications ?</h3>
	<p>Vérifie les changements avant de valider.</p>
	<ul class="changes">
		{#if usernameDirty}<li>
				<span>Pseudo</span><b><s>{data.user.username}</s>{username.trim()}</b>
			</li>{/if}
		{#if emailDirty}<li>
				<span>Email</span><b><s>{data.user.email}</s>{email.trim().toLowerCase()}</b>
			</li>{/if}
		{#if pwdDirty}<li><span>Mot de passe</span><b>Modifié</b></li>{/if}
	</ul>
	<div class="sheet-actions">
		<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
		<button
			class="btn btn-primary"
			type="button"
			disabled={busy}
			onclick={() => profileForm?.requestSubmit()}>Confirmer</button
		>
	</div>
</Sheet>
