import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { createImage, createText, createTree } from '$lib/server/services/documents';
import { cuidSchema, newDocSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouveau document Texte, Image, Arbre ou Relations dans ce dossier. Renvoie { result: DocSummary }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const d = await body(request, newDocSchema);
	const userId = locals.user!.id;
	return run(() =>
		d.type === 'TEXTE'
			? createText(userId, params.id, { title: d.title, html: d.html })
			: d.type === 'ARBRE' || d.type === 'RELATIONS'
				? createTree(userId, params.id, d.title, d.type)
				: createImage(userId, params.id, d.imageId, d.title, d.caption)
	);
};
