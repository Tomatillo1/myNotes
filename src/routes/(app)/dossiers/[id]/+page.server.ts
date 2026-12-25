import { error } from '@sveltejs/kit';
import { DOC_SORTS, type DocSort } from '$lib/documents';
import { parseView, VIEW_COOKIE } from '$lib/folders';
import { listDocuments } from '$lib/server/services/documents';
import { folderNames, listTags, openFolder } from '$lib/server/services/folders';
import { cuidSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, cookies, url }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const userId = locals.user!.id;
	const t = url.searchParams.get('tri');
	const sort: DocSort = t && t in DOC_SORTS ? (t as DocSort) : 'recents';
	const [folder, tags, documents, folders] = await Promise.all([
		openFolder(userId, params.id, !url.searchParams.has('hors-ligne')),
		listTags(userId),
		listDocuments(userId, params.id, sort),
		folderNames(userId)
	]);
	if (!folder) error(404, 'Dossier introuvable');
	return {
		folder,
		tags,
		documents,
		folders,
		sort,
		view: parseView(cookies.get(VIEW_COOKIE.dossier))
	};
};
