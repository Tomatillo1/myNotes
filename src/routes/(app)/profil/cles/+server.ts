import { body, run } from '$lib/server/http';
import { createKey } from '$lib/server/services/api-keys';
import { apiKeySchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouvelle clé API. Renvoie { key } : montrée une seule fois. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const d = await body(request, apiKeySchema);
	return run(() => createKey(locals.user!.id, d.name));
};
