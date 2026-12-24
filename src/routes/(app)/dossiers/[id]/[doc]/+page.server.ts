import { error, redirect } from '@sveltejs/kit';
import { getDocument } from '$lib/server/services/documents';
import { folderNames } from '$lib/server/services/folders';
import { getGraph } from '$lib/server/services/relations';
import { getTree } from '$lib/server/services/tree';
import { cuidSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.id).success || !cuidSchema.safeParse(params.doc).success)
		error(404, 'Document introuvable');
	const userId = locals.user!.id;
	const [doc, folders] = await Promise.all([getDocument(userId, params.doc), folderNames(userId)]);
	if (!doc) error(404, 'Document introuvable');
	// Document déplacé entre-temps : on suit le bon dossier
	if (doc.folderId !== params.id) redirect(303, `/dossiers/${doc.folderId}/${doc.id}`);
	const folder = folders.find((f) => f.id === doc.folderId)!;
	const tree = doc.type === 'ARBRE' ? await getTree(doc.id) : null;
	const graph = doc.type === 'RELATIONS' ? await getGraph(doc.id) : null;
	return { doc, folder, folders, tree, graph };
};
