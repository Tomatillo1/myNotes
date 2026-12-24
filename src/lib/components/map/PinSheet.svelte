<script lang="ts" module>
	/** Nouvelle épingle à un endroit, ou modification d'une épingle. */
	export type PinTarget =
		| { mode: 'new'; lat: number; lng: number; name: string }
		| { mode: 'edit'; id: string };
</script>

<script lang="ts">
	import { COLOR_KEYS } from '$lib/folders';
	import type { MapApi, PinFields } from '$lib/map-client';
	import type { PinT } from '$lib/map';
	import { showToast } from '$lib/toast.svelte';
	import ColorPicker from '../ColorPicker.svelte';
	import ConfirmSheet from '../ConfirmSheet.svelte';
	import Sheet from '../Sheet.svelte';

	type Props = {
		target: PinTarget | null;
		pins: PinT[];
		api: MapApi;
		onclose: () => void;
		/** Épingles à jour + épingle à montrer (null : supprimée) */
		ondone: (pins: PinT[], focus: string | null) => void;
	};
	let { target, pins, api, onclose, ondone }: Props = $props();

	let f = $state<PinFields>({ name: '', note: '', date: '', color: 'bleu', lat: 0, lng: 0 });
	let err = $state<string | null>(null);
	let busy = $state(false);
	let confirmDel = $state(false);
	const editing = $derived(
		target?.mode === 'edit' ? (pins.find((p) => p.id === target.id) ?? null) : null
	);

	let openedFor: PinTarget | null = null;
	$effect(() => {
		if (target === openedFor) return;
		openedFor = target;
		err = null;
		if (!target) return;
		if (target.mode === 'edit') {
			const p = pins.find((x) => x.id === target.id);
			if (p)
				f = { name: p.name, note: p.note, date: p.date, color: p.color, lat: p.lat, lng: p.lng };
		} else
			f = {
				name: target.name,
				note: '',
				date: '',
				color: COLOR_KEYS[pins.length % COLOR_KEYS.length],
				lat: target.lat,
				lng: target.lng
			};
	});

	async function save() {
		if (!f.name.trim()) {
			err = 'Donne un nom au lieu';
			return;
		}
		busy = true;
		err = null;
		try {
			if (editing) {
				const { name, note, date, color } = f;
				ondone(await api.update(editing.id, { name, note, date, color }), editing.id);
			} else {
				const r = await api.add({ ...f });
				ondone(r.pins, r.id);
			}
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!editing) return;
		busy = true;
		try {
			const name = editing.name;
			const list = await api.remove(editing.id);
			confirmDel = false;
			onclose();
			ondone(list, null);
			showToast({ title: 'Épingle supprimée', sub: name });
		} catch (x) {
			showToast({ tone: 'error', title: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!target} label="Épingle" locked {onclose}>
	<h3 class="sheet-title">{editing ? 'Modifier' : 'Nouvelle épingle'}</h3>
	<div class="person-form">
		<label class="pf-label" for="mp-name">Nom</label>
		<input
			id="mp-name"
			class="text-input"
			maxlength="120"
			placeholder="Ex. Château-Gaillard"
			bind:value={f.name}
		/>
		<label class="pf-label" for="mp-date">Date <small>(facultatif)</small></label>
		<input
			id="mp-date"
			class="text-input"
			maxlength="60"
			placeholder="Ex. 1314, vers 1290, XIVe siècle"
			bind:value={f.date}
		/>
		<label class="pf-label" for="mp-note">Note <small>(facultatif)</small></label>
		<textarea
			id="mp-note"
			class="text-input pf-desc"
			maxlength="5000"
			placeholder="Ce qui s’y est passé"
			bind:value={f.note}
		></textarea>
		<span class="pf-label">Couleur</span>
		<ColorPicker value={f.color} onchange={(c) => (f.color = c)} />
		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	</div>
	<div class="sheet-actions">
		<button type="button" class="btn btn-secondary" onclick={onclose}>Annuler</button>
		<button type="button" class="btn btn-primary mp-save" disabled={busy} onclick={save}
			>{editing ? 'Enregistrer' : 'Épingler'}</button
		>
	</div>
	{#if editing}
		<button type="button" class="btn-text danger pf-delete" onclick={() => (confirmDel = true)}
			>Supprimer cette épingle</button
		>
	{/if}
</Sheet>

<ConfirmSheet
	open={confirmDel}
	title="Supprimer « {editing?.name ?? ''} » ?"
	text="Sa note sera supprimée aussi."
	confirmLabel="Supprimer"
	{busy}
	onconfirm={remove}
	onclose={() => (confirmDel = false)}
/>
