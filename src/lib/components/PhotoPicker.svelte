<script lang="ts">
	import { downscale, loadImage, uploadPhoto, type PhotoKind, type Uploaded } from '$lib/photo';
	import { portal } from '$lib/portal';
	import CropView from './CropView.svelte';
	import Icon from './Icon.svelte';

	/**
	 * Boutons « Appareil photo » / « Galerie » → recadrage (dossier, portrait) → envoi.
	 * Pour un document Image : pas de recadrage, la photo est seulement réduite.
	 */
	type Props = {
		kind: PhotoKind;
		onuploaded: (img: Uploaded) => void;
		cameraLabel?: string;
		galleryLabel?: string;
		busy?: boolean;
	};
	let {
		kind,
		onuploaded,
		cameraLabel = 'Prendre une photo',
		galleryLabel = 'Galerie',
		busy = $bindable(false)
	}: Props = $props();

	const SPEC = {
		FOLDER: { aspect: 4 / 3, out: { w: 1200, h: 900 }, title: 'Recadrer l’image' },
		DOCUMENT: null,
		PERSON: { aspect: 1, out: { w: 400, h: 400 }, title: 'Recadrer le portrait' }
	} as const;

	let cam: HTMLInputElement | undefined = $state();
	let gal: HTMLInputElement | undefined = $state();
	let cropping = $state<HTMLImageElement | null>(null);
	let err = $state<string | null>(null);

	async function send(blob: Blob) {
		busy = true;
		err = null;
		try {
			onuploaded(await uploadPhoto(blob, kind));
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function picked(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		err = null;
		try {
			const img = await loadImage(file);
			if (SPEC[kind]) cropping = img;
			else await send(await downscale(img));
		} catch {
			err = 'Photo illisible. Essaie une autre image (JPEG, PNG ou HEIC).';
		}
	}
</script>

<div class="photo-btns">
	<button type="button" class="photo-btn" disabled={busy} onclick={() => cam?.click()}
		><Icon name="camera" />{cameraLabel}</button
	>
	<button type="button" class="photo-btn" disabled={busy} onclick={() => gal?.click()}
		><Icon name="image" />{galleryLabel}</button
	>
</div>
{#if busy}<p class="sheet-note"><span class="spinner"></span>Envoi de la photo…</p>{/if}
{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
<input
	bind:this={cam}
	type="file"
	accept="image/*"
	capture="environment"
	hidden
	onchange={picked}
/>
<input bind:this={gal} type="file" accept="image/*" hidden onchange={picked} />

{#if cropping && SPEC[kind]}
	{@const sp = SPEC[kind]!}
	<div use:portal>
		<CropView
			img={cropping}
			aspect={sp.aspect}
			out={sp.out}
			title={sp.title}
			oncancel={() => (cropping = null)}
			ondone={(b) => {
				cropping = null;
				send(b);
			}}
		/>
	</div>
{/if}
