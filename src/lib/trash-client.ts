/** Côté navigateur : remettre ou effacer un élément de la corbeille. */
import type { TrashItem } from '$lib/trash';

async function send(url: string, method: string) {
	const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' } });
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
}
export const restore = (x: Pick<TrashItem, 'kind' | 'id'>) =>
	send(`/${x.kind === 'dossier' ? 'dossiers' : 'documents'}/${x.id}/restaurer`, 'POST');
export const eraseItem = (id: string) => send(`/corbeille/${id}`, 'DELETE');
export const emptyAll = () => send('/corbeille', 'DELETE');
