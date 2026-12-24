import { json } from '@sveltejs/kit';
import { match } from '$lib/server/api';
import { DomainError } from '$lib/server/errors';
import { memoryStore, rateLimit } from '$lib/server/rate-limit';
import { userOfKey } from '$lib/server/services/api-keys';
import type { RequestHandler } from './$types';

const store = memoryStore();
const fail = (status: number, message: string) => json({ ok: false, message }, { status });

/** API v1 : « Authorization: Bearer mn_… ». La session de l'appli ne compte pas ici. */
const handle: RequestHandler = async ({ params, request, url, getClientAddress }) => {
	const user = await userOfKey(request.headers.get('authorization'));
	if (!user) {
		const ok = await rateLimit(`api-refus:${getClientAddress()}`, 30, 60_000, store);
		return ok ? fail(401, 'Clé API absente ou invalide') : fail(429, 'Trop d’essais');
	}
	if (!(await rateLimit(`api:${user.id}`, 600, 60_000, store)))
		return fail(429, 'Trop de requêtes, attends une minute');
	const r = match(request.method, params.path);
	if (!r) return fail(404, 'Cette action n’existe pas dans l’API');
	try {
		const result = await r.handler({ user, id: r.id, sub: r.sub, url, request });
		return result instanceof Response ? result : json({ ok: true, result: result ?? null });
	} catch (e) {
		if (e instanceof DomainError) return fail(e.status, e.message);
		console.error('[api]', request.method, params.path, e);
		return fail(500, 'Erreur du serveur');
	}
};
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
