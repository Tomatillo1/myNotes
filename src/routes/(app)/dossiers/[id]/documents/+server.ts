import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { createImage, createText } from '$lib/server/services/documents';
import { cuidSchema, newDocSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouveau document Texte ou Image dans ce dossier. Renvoie { result: DocSummary }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const d = await body(request, newDocSchema);
	const userId = locals.user!.id;
	return run(() =>
		d.type === 'TEXTE'
			? createText(userId, params.id, { title: d.title, html: d.html })
			: createImage(userId, params.id, d.imageId, d.title, d.caption)
	);
};
