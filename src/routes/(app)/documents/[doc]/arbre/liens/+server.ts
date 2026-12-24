import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addLink, removeLink } from '$lib/server/services/tree';
import { cuidSchema, linkSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Relie deux personnes déjà dans l'arbre. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Arbre introuvable');
	const d = await body(request, linkSchema);
	return run(() => addLink(locals.user!.id, params.doc, d.kind, d.of, d.other));
};

/** Retire un lien. */
export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Arbre introuvable');
	const d = await body(request, linkSchema);
	return run(() => removeLink(locals.user!.id, params.doc, d.kind, d.of, d.other));
};
