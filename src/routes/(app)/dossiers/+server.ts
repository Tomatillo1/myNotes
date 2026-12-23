import { body, run } from '$lib/server/http';
import { createFolder } from '$lib/server/services/folders';
import { folderSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Crée un dossier. Renvoie { result: FolderSummary }. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const d = await body(request, folderSchema);
	return run(() => createFolder(locals.user!.id, d));
};
