/**
 * Côté navigateur : modifications d'un arbre. Chaque appel renvoie l'arbre à jour.
 */
import type { RelKind, Tree } from '$lib/tree';

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
	const r = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
	return (await r.json()).result as T;
}

export type PersonFields = {
	name: string;
	gender: 'M' | 'F';
	title: string;
	born: string;
	died: string;
	description: string;
	imageId?: string | null;
	familyId: string | null;
};

export function treeApi(docId: string) {
	const base = `/documents/${docId}/arbre`;
	return {
		add: (b: {
			person?: PersonFields;
			existingId?: string;
			rel?: { kind: RelKind; of: string; otherParentId?: string | null };
		}) => send<{ tree: Tree; id: string }>(`${base}/personnes`, 'POST', b),
		update: (id: string, p: Partial<PersonFields>) =>
			send<Tree>(`${base}/personnes/${id}`, 'PATCH', p),
		remove: (id: string) => send<Tree>(`${base}/personnes/${id}`, 'DELETE'),
		unlink: (kind: RelKind, of: string, other: string) =>
			send<Tree>(`${base}/liens`, 'DELETE', { kind, of, other }),
		addFamily: (name: string, color: string) =>
			send<{ tree: Tree; id: string }>(`${base}/familles`, 'POST', { name, color }),
		updateFamily: (id: string, f: { name?: string; color?: string }) =>
			send<Tree>(`${base}/familles/${id}`, 'PATCH', f),
		removeFamily: (id: string) => send<Tree>(`${base}/familles/${id}`, 'DELETE')
	};
}
export type TreeApi = ReturnType<typeof treeApi>;
