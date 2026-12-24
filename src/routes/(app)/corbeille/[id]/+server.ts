import { error } from '@sveltejs/kit';
import { run } from '$lib/server/http';
import { eraseOne } from '$lib/server/services/trash';
import { cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Efface pour de bon un dossier ou un document de ma corbeille. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Introuvable');
	return run(() => eraseOne(locals.user!.id, params.id));
};
