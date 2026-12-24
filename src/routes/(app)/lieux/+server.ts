import { run } from '$lib/server/http';
import { searchPlaces } from '$lib/server/places';
import { placeQuerySchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Recherche d'un lieu (?q=) pour la carte. Renvoie { result: Place[] }. */
export const GET: RequestHandler = async ({ url, locals }) => {
	const q = placeQuerySchema.safeParse(url.searchParams.get('q') ?? '');
	return run(async () => (q.success ? searchPlaces(locals.user!.id, q.data) : []));
};
