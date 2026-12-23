import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteTag, updateTag } from '$lib/server/services/folders';
import { cuidSchema, tagSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Renomme un tag ou change sa couleur. */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Tag introuvable');
	const d = await body(request, tagSchema);
	return run(() => updateTag(locals.user!.id, params.id, d));
};

/** Supprime un tag (retiré des dossiers, les dossiers restent). */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Tag introuvable');
	return run(() => deleteTag(locals.user!.id, params.id));
};
