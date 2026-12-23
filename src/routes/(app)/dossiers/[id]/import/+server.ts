import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { importFile } from '$lib/server/import';
import { rateLimit } from '$lib/server/rate-limit';
import { createText } from '$lib/server/services/documents';
import { cuidSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/**
 * Import de fichiers (multipart, champ « files ») : chaque fichier devient un document Texte.
 * Renvoie ce qui a été créé, les images retirées et les fichiers refusés (avec la raison).
 */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const userId = locals.user!.id;
	if (!(await rateLimit(`import:${userId}`, 60, 60 * 60_000)))
		error(429, 'Trop d’imports. Réessaie dans une heure.');
	const form = await request.formData().catch(() => null);
	const files = (form?.getAll('files') ?? [])
		.filter((f): f is File => f instanceof File)
		.slice(0, 20);
	if (!files.length) error(400, 'Aucun fichier reçu');
	const created: string[] = [];
	const refused: string[] = [];
	let images = 0;
	for (const f of files) {
		try {
			const r = await importFile(f);
			await createText(userId, params.id, { title: r.title, html: r.html });
			created.push(r.title);
			images += r.images;
		} catch (e) {
			if (e instanceof DomainError) {
				if (e.status === 404) error(404, e.message);
				refused.push(e.message);
			} else throw e;
		}
	}
	return json({ created, images, refused });
};
