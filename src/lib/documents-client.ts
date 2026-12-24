/**
 * Côté navigateur : création, enregistrement, déplacement et suppression des documents.
 */
import { invalidateAll } from '$app/navigation';
import type { DocSummary } from '$lib/documents';
import { showToast } from '$lib/toast.svelte';

async function send<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
	const r = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
	return (await r.json()).result as T;
}

export const createTextDoc = (folderId: string) =>
	send<DocSummary>(`/dossiers/${folderId}/documents`, 'POST', { type: 'TEXTE' });
export const createTreeDoc = (folderId: string, type: 'ARBRE' | 'RELATIONS' | 'CARTE' = 'ARBRE') =>
	send<DocSummary>(`/dossiers/${folderId}/documents`, 'POST', { type });
export const createImageDoc = (
	folderId: string,
	imageId: string,
	d: { title?: string; caption?: string } = {}
) => send<DocSummary>(`/dossiers/${folderId}/documents`, 'POST', { type: 'IMAGE', imageId, ...d });

export type DocPatch = {
	title?: string;
	content?: string;
	caption?: string;
	imageId?: string;
	folderId?: string;
};
export const patchDoc = (id: string, p: DocPatch) =>
	send<{ updatedAt: string }>(`/documents/${id}`, 'PATCH', p);

/** Supprime puis propose « Annuler » pendant 5 s. `after` : ce qu'il faut faire ensuite (retour…). */
export async function deleteDocWithUndo(doc: { id: string; title: string }, after?: () => unknown) {
	await send(`/documents/${doc.id}`, 'DELETE');
	await (after?.() ?? invalidateAll());
	showToast({
		title: 'Document dans la corbeille',
		sub: doc.title,
		action: {
			label: 'Annuler',
			run: async () => {
				try {
					await send(`/documents/${doc.id}/restaurer`, 'POST');
					await invalidateAll();
					showToast({ title: 'Document remis', sub: doc.title });
				} catch {
					showToast({ tone: 'error', title: 'Impossible de le remettre' });
				}
			}
		}
	});
}

export type ImportResult = { created: string[]; images: number; refused: string[] };
export async function importFiles(folderId: string, files: File[]): Promise<ImportResult> {
	const form = new FormData();
	for (const f of files) form.append('files', f);
	const r = await fetch(`/dossiers/${folderId}/import`, { method: 'POST', body: form });
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Import impossible');
	return r.json();
}
