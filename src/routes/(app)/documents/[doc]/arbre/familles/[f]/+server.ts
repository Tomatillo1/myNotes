import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteFamily, updateFamily } from '$lib/server/services/tree';
import { cuidSchema, familyPatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; f: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.f).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Famille introuvable');
	const d = await body(request, familyPatchSchema);
	return run(() => updateFamily(locals.user!.id, params.doc, params.f, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Famille introuvable');
	return run(() => deleteFamily(locals.user!.id, params.doc, params.f));
};
