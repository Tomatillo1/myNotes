/**
 * Côté navigateur : appels au serveur pour les dossiers et les tags.
 */
import type { FolderSummary, TagSummary, ViewMode } from '$lib/folders';

export type FolderDraft = {
	name: string;
	description: string;
	icon: string;
	color: string;
	/** null = pas d'image ; absent = inchangée */
	imageId?: string | null;
	tagIds: string[];
};

async function send<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
	const r = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur, réessaie');
	return (await r.json()).result as T;
}

export const createFolder = (d: FolderDraft) => send<FolderSummary>('/dossiers', 'POST', d);
export const updateFolder = (id: string, d: FolderDraft) => send(`/dossiers/${id}`, 'PATCH', d);
export const deleteFolder = (id: string) => send(`/dossiers/${id}`, 'DELETE');

export const createTag = (name: string, color: string) =>
	send<TagSummary>('/tags', 'POST', { name, color });
export const updateTag = (id: string, name: string, color: string) =>
	send(`/tags/${id}`, 'PATCH', { name, color });
export const deleteTag = (id: string) => send(`/tags/${id}`, 'DELETE');

/** Mémorise l'affichage galerie / lignes d'un écran (cookie lu par le serveur, 1 an). */
export function rememberView(cookie: string, v: ViewMode) {
	document.cookie = `${cookie}=${v}; path=/; max-age=31536000; samesite=lax`;
}
