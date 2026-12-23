import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isCronAuthorized } from '$lib/server/cron';
import { prisma } from '$lib/server/prisma';
import { purgeExpiredRateLimits } from '$lib/server/rate-limit';
import type { RequestHandler } from './$types';

/**
 * Ménage hebdomadaire appelé par Vercel Cron (voir vercel.json) : compteurs de tentatives,
 * sessions expirées, jetons de mot de passe périmés. Neon ne se met pas en pause comme
 * Supabase : pas besoin d'appel quotidien pour garder la base éveillée.
 * Sans CRON_SECRET configuré, toute requête est refusée.
 */
export const GET: RequestHandler = async ({ request }) => {
	if (!isCronAuthorized(request.headers.get('authorization'), env.CRON_SECRET)) {
		error(401, 'Non autorisé');
	}
	const now = new Date();
	const [purged, sessions, tokens] = await Promise.all([
		purgeExpiredRateLimits(),
		prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
		prisma.passwordResetToken.deleteMany({
			where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] }
		})
	]);
	return json({
		ok: true,
		purged,
		sessions: sessions.count,
		tokens: tokens.count,
		at: now.toISOString()
	});
};
