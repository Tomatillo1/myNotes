/**
 * Document Carte : épingles (nom, note, date libre, couleur) sur un fond OpenStreetMap.
 * Partagé navigateur / serveur.
 */
export type PinT = {
	id: string;
	name: string;
	note: string;
	date: string;
	color: string;
	lat: number;
	lng: number;
};

/** Résultat de la recherche de lieu. `box` = [ouest, nord, est, sud] quand le lieu est étendu. */
export type Place = {
	name: string;
	/** « Les Andelys, Normandie, France » */
	where: string;
	lat: number;
	lng: number;
	box: [number, number, number, number] | null;
};

export const MAX_PINS = 1000;

export const PIN_SORTS = { ajout: 'Ajout', nom: 'Nom', date: 'Date' } as const;
export type PinSort = keyof typeof PIN_SORTS;

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function roman(s: string): number {
	const v = [...s.toUpperCase()].map((c) => ROMAN[c] ?? 0);
	return v.reduce((sum, n, i) => sum + (n < (v[i + 1] ?? 0) ? -n : n), 0);
}

const MONTHS = [
	'janv',
	'fevr',
	'mars',
	'avr',
	'mai',
	'juin',
	'juil',
	'aou',
	'sept',
	'oct',
	'nov',
	'dec'
];

/**
 * Clé de tri d'une date en texte libre : « 18 mars 1314 », « vers 1290 », « XIVe siècle »,
 * « 52 av. J.-C. ». null si aucune année ne se lit (rangé à la fin).
 */
export function dateKey(text: string): number | null {
	const t = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	if (!t.trim()) return null;
	const bc = /\bav(ant|\.)?\s*(j|notre)/.test(t);
	const century = t.match(/\b([ivxlc]+|\d{1,2})\s*(?:er|eme|e)?\s*s(?:iecle|\.)/);
	if (century) {
		const n = /\d/.test(century[1]) ? Number(century[1]) : roman(century[1]);
		if (n) return bc ? -n * 100 : (n - 1) * 100;
	}
	const year = t.match(/\b\d{3,4}\b/) ?? (bc ? t.match(/\b\d{1,2}\b/) : null);
	if (!year) return null;
	const y = Number(year[0]);
	if (bc) return -y;
	const m = MONTHS.findIndex((x) => new RegExp(`\\b${x}`).test(t));
	const day = m >= 0 ? Number(t.match(/\b(\d{1,2})(?:er)?\s+[a-z]/)?.[1] ?? 0) : 0;
	return y + (m >= 0 ? (m * 31 + day + 1) / 400 : 0);
}

const byName = (a: PinT, b: PinT) =>
	a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });

/** Liste triée (les épingles arrivent dans l'ordre d'ajout) ; sans date lisible : à la fin. */
export function sortPins(pins: PinT[], by: PinSort): PinT[] {
	if (by === 'ajout') return pins;
	if (by === 'nom') return [...pins].sort(byName);
	return [...pins].sort((a, b) => {
		const x = dateKey(a.date);
		const y = dateKey(b.date);
		if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
		return x - y || byName(a, b);
	});
}

type Feature = {
	properties: Record<string, unknown>;
	geometry: { coordinates: [number, number] };
};

/** Lieux « secondaires » : après les villes, châteaux et sites (rues, commerces, bureaux…). */
const MINOR = new Set([
	'highway',
	'office',
	'shop',
	'amenity',
	'railway',
	'public_transport',
	'information'
]);

/** Réponse de Photon (données OpenStreetMap) → résultats propres, sans doublon. */
export function parsePlaces(features: Feature[], max = 6): Place[] {
	const out: (Place & { minor: boolean })[] = [];
	for (const f of features) {
		const p = f.properties;
		const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');
		const name = str('name');
		const [lng, lat] = f.geometry?.coordinates ?? [];
		if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
		const where = [str('city'), str('state') || str('county'), str('country')]
			.filter((x, i, a) => x && x !== name && a.indexOf(x) === i)
			.join(', ');
		// Même nom au même endroit (la ville, la commune et l'arrondissement…) : un seul résultat
		if (out.some((o) => o.name === name && Math.hypot(o.lat - lat, o.lng - lng) < 0.15)) continue;
		const e = p.extent;
		out.push({
			name,
			where,
			lat,
			lng,
			box:
				Array.isArray(e) && e.length === 4 && e.every((n) => Number.isFinite(n))
					? (e as [number, number, number, number])
					: null,
			minor: MINOR.has(str('osm_key'))
		});
	}
	return [...out.filter((o) => !o.minor), ...out.filter((o) => o.minor)]
		.slice(0, max)
		.map(({ name, where, lat, lng, box }) => ({ name, where, lat, lng, box }));
}
