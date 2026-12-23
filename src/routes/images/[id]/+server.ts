import { error } from '@sveltejs/kit';
import { readImage } from '$lib/server/images';
import type { RequestHandler } from './$types';

/** Une photo ne change jamais (une nouvelle photo = un nouvel id) : cache permanent. */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) error(401, 'Non connecté');
	if (!/^[a-z0-9]{20,32}$/.test(params.id)) error(404, 'Image introuvable');
	const img = await readImage(locals.user.id, params.id);
	if (!img) error(404, 'Image introuvable');
	return new Response(img.data, {
		headers: {
			'Content-Type': img.mime,
			'Cache-Control': 'private, max-age=31536000, immutable',
			'Content-Security-Policy': "default-src 'none'",
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
