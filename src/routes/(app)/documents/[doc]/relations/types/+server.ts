import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addType } from '$lib/server/services/relations';
import { cuidSchema, relTypeSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	const d = await body(request, relTypeSchema);
	return run(() => addType(locals.user!.id, params.doc, d));
};
