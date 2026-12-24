import { parseTagParam, parseView, VIEW_COOKIE, type FolderSort } from '$lib/folders';
import { countFolders, listFolders, listTags } from '$lib/server/services/folders';
import { countTrash } from '$lib/server/services/trash';
import type { PageServerLoad } from './$types';

/** Accueil : mes dossiers (filtrés par tags ?tags=a,b, triés ?tri=az) et mes tags. */
export const load: PageServerLoad = async ({ url, locals, cookies }) => {
	const userId = locals.user!.id;
	const [tags, trash] = await Promise.all([listTags(userId), countTrash(userId)]);
	// Un tag supprimé entre-temps est simplement ignoré
	const selected = parseTagParam(url.searchParams.get('tags')).filter((id) =>
		tags.some((t) => t.id === id)
	);
	const sort: FolderSort = url.searchParams.get('tri') === 'az' ? 'az' : 'recents';
	const folders = await listFolders(userId, { tagIds: selected, sort });
	const total = selected.length ? await countFolders(userId) : folders.length;
	return {
		folders,
		tags,
		selected,
		sort,
		total,
		trash,
		view: parseView(cookies.get(VIEW_COOKIE.accueil))
	};
};
