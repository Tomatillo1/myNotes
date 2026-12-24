/**
 * Clés API d'un compte. La clé n'est montrée qu'une fois : la base n'en garde que l'empreinte.
 * Elle n'ouvre que /api/v1 (voir ce routeur), jamais les pages ni les réglages du compte.
 */
import { randomToken, sha256 } from '$lib/server/auth/session';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';

const MAX_KEYS = 5;
const KEY_RE = /^mn_[A-Za-z0-9_-]{43}$/;

export async function listKeys(userId: string) {
	const rows = await prisma.apiKey.findMany({
		where: { userId },
		select: { id: true, name: true, createdAt: true, lastUsedAt: true },
		orderBy: { createdAt: 'asc' }
	});
	return rows.map((k) => ({
		id: k.id,
		name: k.name,
		createdAt: k.createdAt.toISOString(),
		lastUsedAt: k.lastUsedAt?.toISOString() ?? null
	}));
}

/** Renvoie la clé en clair : la seule fois où elle existe hors de l'appareil. */
export async function createKey(userId: string, name: string) {
	if ((await prisma.apiKey.count({ where: { userId } })) >= MAX_KEYS)
		throw new DomainError(409, `${MAX_KEYS} clés au plus : supprimes-en une d’abord`);
	const key = `mn_${randomToken()}`;
	await prisma.apiKey.create({ data: { userId, name, keyHash: sha256(key) } });
	return { key };
}

export async function deleteKey(userId: string, id: string) {
	const r = await prisma.apiKey.deleteMany({ where: { id, userId } });
	if (!r.count) throw new DomainError(404, 'Clé introuvable');
}

/** Compte de la clé « Authorization: Bearer mn_… », ou null. */
export async function userOfKey(header: string | null) {
	const key = header?.match(/^Bearer (\S+)$/i)?.[1];
	if (!key || !KEY_RE.test(key)) return null;
	const row = await prisma.apiKey.findUnique({
		where: { keyHash: sha256(key) },
		select: { id: true, lastUsedAt: true, user: { select: { id: true, username: true } } }
	});
	if (!row) return null;
	// « Utilisée il y a… » : une écriture toutes les 5 minutes au plus
	if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 300_000)
		await prisma.apiKey.updateMany({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
	return row.user;
}
