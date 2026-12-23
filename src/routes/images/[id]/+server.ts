import { error } from '@sveltejs/kit';
import sharp from 'sharp';
import { readImage } from '$lib/server/images';
import type { RequestHandler } from './$types';

/**
 * Une photo ne change jamais (une nouvelle photo = un nouvel id) : cache permanent.
 * `?mini` : miniature 360 px (liste des documents), calculée à la demande puis gardée par le
 * navigateur.
 */
export const GET: RequestHandler = async ({ params, locals, url }) => {
	if (!locals.user) error(401, 'Non connecté');
	if (!/^[a-z0-9]{20,32}$/.test(params.id)) error(404, 'Image introuvable');
	const img = await readImage(locals.user.id, params.id);
	if (!img) error(404, 'Image introuvable');
	const body = url.searchParams.has('mini')
		? new Uint8Array(
				await sharp(img.data).resize(360, 360, { fit: 'inside' }).webp({ quality: 72 }).toBuffer()
			)
		: img.data;
	return new Response(body, {
		headers: {
			'Content-Type': url.searchParams.has('mini') ? 'image/webp' : img.mime,
			'Cache-Control': 'private, max-age=31536000, immutable',
			'Content-Security-Policy': "default-src 'none'",
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
