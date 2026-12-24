import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addPerson } from '$lib/server/services/tree';
import { addPersonSchema, cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Ajoute une personne (ou relie une personne déjà là). Renvoie { tree, id }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Arbre introuvable');
	const d = await body(request, addPersonSchema);
	return run(() => addPerson(locals.user!.id, params.doc, d));
};
