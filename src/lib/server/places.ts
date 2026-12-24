/**
 * Recherche de lieux : Photon (données OpenStreetMap), qui accepte la recherche pendant la frappe
 * — Nominatim l'interdit. Passe par notre serveur : réponses gardées en mémoire et service
 * remplaçable sans changer l'appli (variable PLACES_URL).
 */
import { env } from '$env/dynamic/private';
import { DomainError } from '$lib/server/errors';
import { memoryStore, rateLimit } from '$lib/server/rate-limit';
import { parsePlaces, type Place } from '$lib/map';

const cache = new Map<string, Place[]>();
const MAX_CACHE = 500;
// En mémoire : une écriture en base à chaque lettre tapée serait plus chère que la recherche
const store = memoryStore();

export async function searchPlaces(userId: string, q: string): Promise<Place[]> {
	const key = q.trim().toLocaleLowerCase('fr');
	const hit = cache.get(key);
	if (hit) return hit;
	if (!(await rateLimit(`lieux:${userId}`, 60, 60_000, store)))
		throw new DomainError(429, 'Trop de recherches, attends une minute');
	const url = new URL(env.PLACES_URL || 'https://photon.komoot.io/api/');
	url.searchParams.set('q', key);
	url.searchParams.set('lang', 'fr');
	url.searchParams.set('limit', '15');
	let places: Place[];
	try {
		const r = await fetch(url, {
			headers: { 'User-Agent': 'myNotes/1.0 (+https://mynotes-tomatillo.vercel.app)' },
			signal: AbortSignal.timeout(8000)
		});
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		places = parsePlaces((await r.json()).features ?? []);
	} catch (e) {
		console.error('[lieux]', (e as Error).message);
		throw new DomainError(502, 'Recherche indisponible pour le moment, réessaie');
	}
	if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
	cache.set(key, places);
	return places;
}
