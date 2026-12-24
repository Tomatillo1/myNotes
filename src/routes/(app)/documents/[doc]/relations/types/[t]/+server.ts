import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteType, updateType } from '$lib/server/services/relations';
import { cuidSchema, relTypePatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; t: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.t).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Type introuvable');
	const d = await body(request, relTypePatchSchema);
	return run(() => updateType(locals.user!.id, params.doc, params.t, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Type introuvable');
	return run(() => deleteType(locals.user!.id, params.doc, params.t));
};
