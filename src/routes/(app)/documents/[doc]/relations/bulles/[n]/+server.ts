import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteNode, updateNode } from '$lib/server/services/relations';
import { cuidSchema, relNodePatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

const ok = (p: { doc: string; n: string }) =>
	cuidSchema.safeParse(p.doc).success && cuidSchema.safeParse(p.n).success;

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!ok(params)) error(404, 'Bulle introuvable');
	const d = await body(request, relNodePatchSchema);
	return run(() => updateNode(locals.user!.id, params.doc, params.n, d));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!ok(params)) error(404, 'Bulle introuvable');
	return run(() => deleteNode(locals.user!.id, params.doc, params.n));
};
