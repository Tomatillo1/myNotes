import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { createFamily } from '$lib/server/services/tree';
import { cuidSchema, familySchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Arbre introuvable');
	const d = await body(request, familySchema);
	return run(() => createFamily(locals.user!.id, params.doc, d));
};
