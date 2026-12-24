import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deletePerson, updatePerson } from '$lib/server/services/tree';
import { cuidSchema, personPatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; p: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.p).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Personne introuvable');
	const d = await body(request, personPatchSchema);
	return run(() => updatePerson(locals.user!.id, params.doc, params.p, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Personne introuvable');
	return run(() => deletePerson(locals.user!.id, params.doc, params.p));
};
