<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { showToast } from '$lib/toast.svelte';
	import { applyTheme, type ThemeName } from '$lib/theme';
	import Avatar from '$lib/components/Avatar.svelte';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// ----- Photo de profil
	const AVATAR_MAX = 2 * 1024 * 1024;
	const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
	let avatarBusy = $state(false);
	let avatarForm: HTMLFormElement | undefined = $state();
	let avatarError = $state<string | null>(null);

	function onAvatarPick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		avatarError = null;
		if (!f) return;
		if (!AVATAR_TYPES.includes(f.type)) avatarError = 'Formats acceptés : JPEG, PNG ou WebP';
		else if (f.size > AVATAR_MAX) avatarError = 'Image trop lourde (2 Mo maximum)';
		if (avatarError) {
			input.value = '';
			return;
		}
		avatarForm?.requestSubmit();
	}

	// ----- Apparence : appliquée tout de suite, enregistrée sur le compte (même thème partout)
	let theme = $derived<ThemeName>(data.user.theme);
	let themeBusy = $state(false);
	async function setTheme(t: ThemeName) {
		if (t === theme || themeBusy) return;
		const before = theme;
		theme = t;
		applyTheme(t);
		themeBusy = true;
		try {
			const r = await fetch(resolve('/profil/preferences'), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ theme: t })
			});
			if (!r.ok) throw new Error();
			await invalidateAll();
		} catch {
			theme = before;
			applyTheme(before);
			showToast({ tone: 'error', title: 'Erreur, réessaie' });
		} finally {
			themeBusy = false;
		}
	}

	// ----- Déconnexion / suppression
	let sheet = $state<'logout' | 'delete' | null>(null);
	let deletePwd = $state('');
	let busy = $state(false);
</script>

<svelte:head><title>Profil · myNotes</title></svelte:head>

<Topbar title="Profil" back={resolve('/')} />
<main class="content profile">
	<div class="profile-card">
		<div class="avatar-xl">
			<Avatar username={data.user.username} version={data.user.avatarVersion} xl />
			<form
				bind:this={avatarForm}
				method="POST"
				action="?/avatar"
				enctype="multipart/form-data"
				use:enhance={() => {
					avatarBusy = true;
					return async ({ result, update }) => {
						avatarBusy = false;
						if (result.type === 'failure')
							avatarError = (result.data?.message as string) ?? 'Erreur';
						else if (result.type === 'success') showToast({ title: 'Photo mise à jour' });
						await update();
					};
				}}
			>
				<label class="avatar-edit" aria-label="Changer de photo">
					<Icon name="camera" />
					<input
						type="file"
						name="avatar"
						accept="image/jpeg,image/png,image/webp"
						onchange={onAvatarPick}
						disabled={avatarBusy}
					/>
				</label>
			</form>
		</div>
		<div class="profile-id">
			<h2>{data.user.username}</h2>
			<p>{data.user.email}</p>
		</div>
	</div>
	{#if avatarError}<p class="form-error" role="alert">{avatarError}</p>{/if}

	<div class="set-label">Apparence</div>
	<div class="seg-theme" role="radiogroup" aria-label="Thème">
		<button
			type="button"
			role="radio"
			aria-checked={theme === 'CLAIR'}
			class:on={theme === 'CLAIR'}
			onclick={() => setTheme('CLAIR')}><Icon name="sun" />Clair</button
		>
		<button
			type="button"
			role="radio"
			aria-checked={theme === 'SOMBRE'}
			class:on={theme === 'SOMBRE'}
			onclick={() => setTheme('SOMBRE')}><Icon name="moon" />Sombre</button
		>
	</div>

	<div class="set-label">Compte</div>
	<div class="set-list">
		<a href={resolve('/profil/compte')}
			><Icon name="user" />Pseudo et email<Icon name="chev" class="chev" /></a
		>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- chemin résolu + paramètre -->
		<a href={resolve('/profil/compte') + '?mdp=1'}
			><Icon name="lock" />Mot de passe<Icon name="chev" class="chev" /></a
		>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
		<button type="button" onclick={() => (sheet = 'logout')}
			><Icon name="logout" />Se déconnecter</button
		>
	</div>

	<div class="set-label">Clé API</div>
	<div class="api-card">
		<p>
			Génère une clé API pour connecter un assistant IA ou un autre outil à tes notes. Si tu n’en as
			pas l’usage, ignore cette partie.
		</p>
		<button class="btn btn-secondary" type="button" disabled
			><Icon name="key" />Générer une clé API</button
		>
		<p class="soon"><Icon name="clock" />Arrive à l’étape 6.</p>
	</div>

	<button class="danger-link" type="button" onclick={() => ((deletePwd = ''), (sheet = 'delete'))}
		>Supprimer mon compte</button
	>
</main>

<!-- Déconnexion -->
<Sheet open={sheet === 'logout'} label="Se déconnecter ?" onclose={() => (sheet = null)} confirm>
	<div class="big-icon danger"><Icon name="logout" /></div>
	<h3>Se déconnecter ?</h3>
	<p>Tu pourras te reconnecter à tout moment avec ton email.</p>
	<form
		method="POST"
		action="/logout"
		class="sheet-actions"
		onsubmit={() => navigator.serviceWorker?.controller?.postMessage('clear-pages')}
	>
		<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
		<button class="btn btn-danger" type="submit">Se déconnecter</button>
	</form>
</Sheet>

<!-- Suppression du compte -->
<Sheet
	open={sheet === 'delete'}
	label="Supprimer ton compte ?"
	onclose={() => (sheet = null)}
	confirm
>
	<div class="big-icon danger"><Icon name="trash" /></div>
	<h3>Supprimer ton compte ?</h3>
	<p>
		Tous tes dossiers, documents et ta photo seront définitivement effacés. Cette action est
		irréversible.
	</p>
	<form
		method="POST"
		action="?/delete"
		onsubmit={() => navigator.serviceWorker?.controller?.postMessage('clear-pages')}
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				busy = false;
				await update({ reset: false });
			};
		}}
	>
		<Field
			label="Confirme avec ton mot de passe"
			name="password"
			icon="lock"
			type="password"
			autocomplete="current-password"
			reveal
			bind:value={deletePwd}
			error={form?.scope === 'delete' && 'message' in form ? form.message : null}
		/>
		<div class="sheet-actions">
			<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
			<button class="btn btn-danger" type="submit" disabled={!deletePwd || busy}>Supprimer</button>
		</div>
	</form>
</Sheet>
