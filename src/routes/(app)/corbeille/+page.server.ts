import { listTrash } from '$lib/server/services/trash';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	items: await listTrash(locals.user!.id)
});
