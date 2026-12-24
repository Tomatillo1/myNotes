import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteLink, updateLink } from '$lib/server/services/relations';
import { cuidSchema, relLinkPatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; l: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.l).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Lien introuvable');
	const d = await body(request, relLinkPatchSchema);
	return run(() => updateLink(locals.user!.id, params.doc, params.l, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Lien introuvable');
	return run(() => deleteLink(locals.user!.id, params.doc, params.l));
};
