import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteFolder, updateFolder } from '$lib/server/services/folders';
import { cuidSchema, folderSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Modifie un dossier (nom, description, image ou icône + couleur, tags). */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const d = await body(request, folderSchema);
	return run(() => updateFolder(locals.user!.id, params.id, d));
};

/** Met un dossier et ce qu'il contient à la corbeille (30 jours). */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	return run(() => deleteFolder(locals.user!.id, params.id));
};
