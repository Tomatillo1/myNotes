import { body, run } from '$lib/server/http';
import { createTag } from '$lib/server/services/folders';
import { tagSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Crée un tag. Renvoie { result: TagSummary }. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const d = await body(request, tagSchema);
	return run(() => createTag(locals.user!.id, d));
};
