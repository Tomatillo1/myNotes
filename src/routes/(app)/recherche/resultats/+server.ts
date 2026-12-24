import { run } from '$lib/server/http';
import { searchAll } from '$lib/server/services/search';
import type { RequestHandler } from './$types';

/** Recherche dans toutes mes notes (?q=). Renvoie { result: SearchResult }. */
export const GET: RequestHandler = ({ url, locals }) =>
	run(() => searchAll(locals.user!.id, (url.searchParams.get('q') ?? '').slice(0, 120)));
