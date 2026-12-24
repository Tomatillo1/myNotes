import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addPin } from '$lib/server/services/map';
import { cuidSchema, pinSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouvelle épingle. Renvoie { pins, id }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Carte introuvable');
	const d = await body(request, pinSchema);
	return run(() => addPin(locals.user!.id, params.doc, d));
};
