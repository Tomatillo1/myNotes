import { run } from '$lib/server/http';
import { emptyTrash } from '$lib/server/services/trash';
import type { RequestHandler } from './$types';

/** Vide ma corbeille, définitivement. */
export const DELETE: RequestHandler = ({ locals }) => run(() => emptyTrash(locals.user!.id));
