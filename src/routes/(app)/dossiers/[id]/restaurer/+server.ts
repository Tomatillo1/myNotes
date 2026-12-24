import { error } from '@sveltejs/kit';
import { run } from '$lib/server/http';
import { restoreFolder } from '$lib/server/services/trash';
import { cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Sort un dossier de la corbeille, avec ses documents. */
export const POST: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	return run(() => restoreFolder(locals.user!.id, params.id));
};
