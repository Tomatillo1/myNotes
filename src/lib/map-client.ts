/** Côté navigateur : épingles d'une carte et recherche de lieux. */
import type { PinT, Place } from '$lib/map';

async function send<T>(url: string, init: RequestInit = {}): Promise<T> {
	const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
	return (await r.json()).result as T;
}
const json = (method: string, b?: unknown): RequestInit => ({
	method,
	body: b ? JSON.stringify(b) : undefined
});

export type PinFields = Omit<PinT, 'id'>;

export function mapApi(docId: string) {
	const base = `/documents/${docId}/carte/epingles`;
	return {
		add: (p: PinFields) => send<{ pins: PinT[]; id: string }>(base, json('POST', p)),
		update: (id: string, p: Partial<PinFields>) => send<PinT[]>(`${base}/${id}`, json('PATCH', p)),
		remove: (id: string) => send<PinT[]>(`${base}/${id}`, json('DELETE'))
	};
}
export type MapApi = ReturnType<typeof mapApi>;

export const findPlaces = (q: string, signal: AbortSignal) =>
	send<Place[]>(`/lieux?q=${encodeURIComponent(q)}`, { signal });
