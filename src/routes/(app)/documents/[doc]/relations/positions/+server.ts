import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { movNodes } from '$lib/server/services/relations';
import { cuidSchema, relMovesSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Bulles déplacées (au doigt, ou « Ranger »). */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	const d = await body(request, relMovesSchema);
	return run(() => movNodes(locals.user!.id, params.doc, d.moves));
};
