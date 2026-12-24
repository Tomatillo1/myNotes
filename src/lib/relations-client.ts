/**
 * Côté navigateur : modifications d'un document Relations. Chaque appel renvoie le dessin à jour
 * (sauf les déplacements).
 */
import type { Graph, LinkArrow, LinkStyle } from '$lib/relations';

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
	const r = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
	return (await r.json()).result as T;
}

export type NodeFields = {
	name: string;
	description: string;
	color: string;
	imageId?: string | null;
};
export type TypeFields = { name: string; color: string; style: LinkStyle; arrow: LinkArrow };

export function relApi(docId: string) {
	const base = `/documents/${docId}/relations`;
	return {
		addNode: (b: {
			node: NodeFields & { x?: number; y?: number };
			link?: { other: string; typeId: string; note?: string; out?: boolean };
		}) => send<{ graph: Graph; id: string }>(`${base}/bulles`, 'POST', b),
		updateNode: (id: string, p: Partial<NodeFields>) =>
			send<Graph>(`${base}/bulles/${id}`, 'PATCH', p),
		removeNode: (id: string) => send<Graph>(`${base}/bulles/${id}`, 'DELETE'),
		move: (moves: { id: string; x: number; y: number }[]) =>
			send<null>(`${base}/positions`, 'PUT', { moves }),
		addType: (t: TypeFields) => send<{ graph: Graph; id: string }>(`${base}/types`, 'POST', t),
		updateType: (id: string, t: Partial<TypeFields>) =>
			send<Graph>(`${base}/types/${id}`, 'PATCH', t),
		removeType: (id: string) => send<Graph>(`${base}/types/${id}`, 'DELETE'),
		addLink: (l: { from: string; to: string; typeId: string; note?: string }) =>
			send<Graph>(`${base}/liens`, 'POST', l),
		updateLink: (id: string, p: { typeId?: string; note?: string; swap?: boolean }) =>
			send<Graph>(`${base}/liens/${id}`, 'PATCH', p),
		removeLink: (id: string) => send<Graph>(`${base}/liens/${id}`, 'DELETE')
	};
}
export type RelApi = ReturnType<typeof relApi>;
