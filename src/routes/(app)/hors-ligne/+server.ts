import { json } from '@sveltejs/kit';
import { version } from '$app/environment';
import { VIEW_COOKIE } from '$lib/folders';
import { copyList } from '$lib/server/services/offline';
import type { RequestHandler } from './$types';

/** Tout ce que l'appli doit garder pour la lecture hors ligne. `?ping` : le réseau répond-il ? */
export const GET: RequestHandler = async ({ locals, cookies, url }) => {
	if (url.searchParams.has('ping')) return new Response(null, { status: 204 });
	const views = Object.values(VIEW_COOKIE).map((c) => cookies.get(c) ?? '');
	return json(await copyList(locals.user!.id, [version, ...views].join('|')));
};
