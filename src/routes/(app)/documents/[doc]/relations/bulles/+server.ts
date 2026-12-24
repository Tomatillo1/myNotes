import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addNode } from '$lib/server/services/relations';
import { addRelNodeSchema, cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouvelle bulle (éventuellement reliée tout de suite). Renvoie { graph, id }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	const d = await body(request, addRelNodeSchema);
	return run(() => addNode(locals.user!.id, params.doc, d));
};
