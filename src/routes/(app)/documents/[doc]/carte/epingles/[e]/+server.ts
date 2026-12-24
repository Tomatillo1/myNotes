import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deletePin, updatePin } from '$lib/server/services/map';
import { cuidSchema, pinPatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; e: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.e).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Épingle introuvable');
	const d = await body(request, pinPatchSchema);
	return run(() => updatePin(locals.user!.id, params.doc, params.e, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Épingle introuvable');
	return run(() => deletePin(locals.user!.id, params.doc, params.e));
};
