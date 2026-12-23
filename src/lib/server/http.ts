import { error, json } from '@sveltejs/kit';
import type { z } from 'zod';
import { DomainError } from '$lib/server/errors';

/** Lit et valide un corps JSON ; 400 avec le premier message d'erreur sinon. */
export async function body<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	return parsed.data;
}

/** Exécute une action métier et renvoie du JSON ; DomainError → code HTTP + message. */
export async function run<T>(fn: () => Promise<T>) {
	try {
		return json({ ok: true, result: (await fn()) ?? null });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
}
