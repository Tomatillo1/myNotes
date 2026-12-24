<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type * as Leaflet from 'leaflet';
	import { onMount } from 'svelte';
	import { colorHex } from '$lib/folders';
	import type { PinT, Place } from '$lib/map';

	/**
	 * Fond OpenStreetMap (Leaflet) et épingles avec leur nom. Toucher une épingle ouvre sa fiche,
	 * appuyer longuement sur la carte en pose une. En sombre, les images de la carte sont
	 * inversées par le CSS (OpenStreetMap ne fournit que le fond clair).
	 */
	type Props = {
		pins: PinT[];
		tiles: string;
		selected: string | null;
		/** Épingle à montrer à l'ouverture (sinon toutes) */
		start?: string | null;
		/** Épingle en cours de déplacement (glisser, ou toucher la carte) */
		moving: string | null;
		/** Lieu trouvé par la recherche, pas encore épinglé */
		preview: Place | null;
		onopen: (id: string) => void;
		onlong: (lat: number, lng: number) => void;
		onbackground: () => void;
		onmoved: (lat: number, lng: number) => void;
	};
	let {
		start = null,
		pins,
		tiles,
		selected,
		moving,
		preview,
		onopen,
		onlong,
		onbackground,
		onmoved
	}: Props = $props();

	let el: HTMLDivElement;
	let ready = $state(false);
	let L: typeof Leaflet;
	let map: Leaflet.Map;
	let layer: Leaflet.LayerGroup;
	const markers: Record<string, Leaflet.Marker> = {};

	const PIN =
		'<svg viewBox="0 0 30 38" aria-hidden="true"><path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.2 15 37 15 37s14-11.8 14-22.1C29 7.2 22.7 1 15 1z"/><circle cx="15" cy="14.5" r="4.6"/></svg>';

	function icon(name: string, color: string, cls = ''): Leaflet.DivIcon {
		const box = document.createElement('div');
		box.className = `mp ${cls}`;
		box.style.setProperty('--c', color);
		box.innerHTML = PIN;
		const label = document.createElement('span');
		label.className = 'mp-name';
		label.textContent = name; // texte de l'utilisateur : jamais en HTML
		box.append(label);
		return L.divIcon({ html: box, className: 'mp-anchor', iconSize: [0, 0] });
	}

	onMount(() => {
		let dead = false;
		let ro: ResizeObserver | undefined;
		(async () => {
			L = (await import('leaflet')).default;
			if (dead) return;
			map = L.map(el, {
				zoomControl: false,
				attributionControl: false,
				minZoom: 2,
				worldCopyJump: true
			}).setView([47, 3], 5);
			L.control
				.attribution({ prefix: false, position: 'bottomright' })
				.addAttribution(
					'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
				)
				.addTo(map);
			L.tileLayer(tiles, { maxZoom: 19 }).addTo(map);
			layer = L.layerGroup().addTo(map);
			map.on('contextmenu', (e) => {
				if (moving) return;
				const p = e.latlng.wrap();
				navigator.vibrate?.(10);
				onlong(p.lat, p.lng);
			});
			map.on('click', (e) => {
				if (!moving) return onbackground();
				const p = e.latlng.wrap();
				markers[moving]?.setLatLng(p);
				onmoved(p.lat, p.lng);
			});
			map.on('zoomend', declutter);
			ro = new ResizeObserver(() => map.invalidateSize());
			ro.observe(el);
			ready = true;
			if (pins.some((p) => p.id === start)) focus(start!);
			else fit(false);
		})();
		return () => {
			dead = true;
			ro?.disconnect();
			map?.remove();
		};
	});

	// Épingles redessinées à chaque changement (quelques dizaines : immédiat)
	$effect(() => {
		if (!ready) return;
		layer.clearLayers();
		for (const id of Object.keys(markers)) delete markers[id];
		for (const p of pins) {
			const on = p.id === selected || p.id === moving;
			const m = L.marker([p.lat, p.lng], {
				icon: icon(
					p.name,
					colorHex(p.color),
					`${on ? 'on' : ''} ${moving === p.id ? 'moving' : ''}`
				),
				zIndexOffset: on ? 10_000 : 0,
				draggable: moving === p.id,
				alt: p.name
			});
			m.on('click', () => {
				if (!moving) onopen(p.id);
			});
			m.on('dragend', () => {
				const at = m.getLatLng().wrap();
				onmoved(at.lat, at.lng);
			});
			m.addTo(layer);
			markers[p.id] = m;
		}
		if (preview)
			L.marker([preview.lat, preview.lng], {
				icon: icon(preview.name, 'var(--text)', 'on preview'),
				zIndexOffset: 20_000,
				interactive: false
			}).addTo(layer);
		declutter();
	});

	/** Noms qui se chevauchent : on n'en montre qu'un (celui de l'épingle choisie d'abord). */
	function declutter() {
		const boxes = [...el.querySelectorAll<HTMLElement>('.mp')].sort(
			(a, b) => Number(b.classList.contains('on')) - Number(a.classList.contains('on'))
		);
		const taken: DOMRect[] = [];
		for (const b of boxes) {
			const label = b.querySelector<HTMLElement>('.mp-name')!;
			label.classList.remove('off');
			const r = label.getBoundingClientRect();
			const hit = taken.some(
				(t) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top
			);
			if (hit) label.classList.add('off');
			else taken.push(r);
		}
	}

	/** Place libre : sous la recherche, au-dessus de la fiche du bas. */
	const PAD = { paddingTopLeft: [46, 116], paddingBottomRight: [140, 60] } as const;

	/** Toutes les épingles à l'écran (sans épingle : l'Europe de l'Ouest). */
	export function fit(animate = true) {
		if (!ready || !pins.length) return;
		map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), {
			paddingTopLeft: [...PAD.paddingTopLeft],
			paddingBottomRight: [...PAD.paddingBottomRight],
			maxZoom: 11,
			animate
		});
	}

	/** Centre sur un point, un peu au-dessus du milieu (la fiche occupe le bas). */
	function look(lat: number, lng: number, zoom: number) {
		const at = map.project([lat, lng], zoom).add([0, 70]);
		map.setView(map.unproject(at, zoom), zoom);
	}
	export function focus(id: string) {
		const p = pins.find((x) => x.id === id);
		if (ready && p) look(p.lat, p.lng, Math.max(map.getZoom(), 9));
	}
	/** Épingle touchée : la carte ne bouge que si la fiche allait la cacher. */
	export function reveal(id: string) {
		const p = pins.find((x) => x.id === id);
		if (ready && p)
			map.panInside([p.lat, p.lng], { paddingTopLeft: [40, 116], paddingBottomRight: [40, 270] });
	}
	export function show(p: Place) {
		if (!ready) return;
		const z = p.box
			? map.getBoundsZoom([
					[p.box[1], p.box[0]],
					[p.box[3], p.box[2]]
				])
			: 14;
		look(p.lat, p.lng, Math.min(Math.max(z, 4), 15));
	}
</script>

<div bind:this={el} class="map-canvas" role="application" aria-label="Carte"></div>
