import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteDocument, updateDocument } from '$lib/server/services/documents';
import { cuidSchema, docPatchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Modifie un document : titre, texte, légende, image, ou dossier (déplacer). */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	const p = await body(request, docPatchSchema);
	return run(() => updateDocument(locals.user!.id, params.doc, p));
};

/** Supprime un document (récupérable quelques instants avec « Annuler »). */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.doc).success) error(404, 'Document introuvable');
	return run(() => deleteDocument(locals.user!.id, params.doc));
};
