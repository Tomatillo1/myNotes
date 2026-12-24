import { error } from '@sveltejs/kit';
import { run } from '$lib/server/http';
import { restoreDocument } from '$lib/server/services/trash';
import { cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** « Annuler » ou « Remettre » (corbeille) : le document revient dans son dossier. */
export const POST: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	return run(() => restoreDocument(locals.user!.id, params.doc));
};
