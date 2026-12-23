import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { saveImage } from '$lib/server/images';
import { rateLimit } from '$lib/server/rate-limit';
import type { RequestHandler } from './$types';

const KINDS = ['FOLDER', 'DOCUMENT', 'PERSON'] as const;

/** Envoi d'une photo (formulaire multipart : file, kind). Renvoie { id, url }. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Non connecté');
	const form = await request.formData().catch(() => null);
	const kind = form?.get('kind');
	const file = form?.get('file');
	if (!form || !KINDS.includes(kind as (typeof KINDS)[number]) || !(file instanceof File))
		error(400, 'Requête invalide');
	if (!(await rateLimit(`img:${locals.user.id}`, 60, 60 * 60_000)))
		error(429, 'Trop de photos envoyées. Réessaie dans une heure.');
	try {
		return json(await saveImage(locals.user.id, file, kind as (typeof KINDS)[number]));
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
