import { error, redirect } from '@sveltejs/kit';
import { getDocument } from '$lib/server/services/documents';
import { folderNames } from '$lib/server/services/folders';
import { env } from '$env/dynamic/private';
import { getPins } from '$lib/server/services/map';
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
	// Fond de carte remplaçable sans nouvelle version (demandé par OpenStreetMap)
	const map =
		doc.type === 'CARTE'
			? {
					pins: await getPins(doc.id),
					tiles: env.TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
				}
			: null;
	return { doc, folder, folders, tree, graph, map };
};
