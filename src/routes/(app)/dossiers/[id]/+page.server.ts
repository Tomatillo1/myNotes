import { error } from '@sveltejs/kit';
import { parseView, VIEW_COOKIE } from '$lib/folders';
import { listTags, openFolder } from '$lib/server/services/folders';
import { cuidSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, cookies }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const userId = locals.user!.id;
	const [folder, tags] = await Promise.all([openFolder(userId, params.id), listTags(userId)]);
	if (!folder) error(404, 'Dossier introuvable');
	return { folder, tags, view: parseView(cookies.get(VIEW_COOKIE.dossier)) };
};
