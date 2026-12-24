import { error } from '@sveltejs/kit';
import { run } from '$lib/server/http';
import { deleteKey } from '$lib/server/services/api-keys';
import { cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Supprime une clé : elle cesse de fonctionner tout de suite. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Clé introuvable');
	return run(() => deleteKey(locals.user!.id, params.id));
};
