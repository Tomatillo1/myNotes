/**
 * Dossiers et tags d'un utilisateur. Chaque fonction filtre par userId : on ne touche
 * jamais aux dossiers ou tags d'un autre compte.
 */
import { Prisma } from '../../../../generated/client';
import { prisma } from '$lib/server/prisma';
import { DomainError, isUniqueViolation } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import { purgeDeleted } from '$lib/server/services/trash';
import type { FolderSort, FolderSummary, TagSummary } from '$lib/folders';

export type FolderInput = {
	name: string;
	description: string;
	icon: string;
	color: string;
	/** null = pas d'image ; absent = inchangée */
	imageId?: string | null;
	tagIds: string[];
};
export type TagInput = { name: string; color: string };

const MAX_FOLDERS = 1000;
const MAX_TAGS = 200;

const folderSelect = {
	id: true,
	name: true,
	description: true,
	icon: true,
	color: true,
	imageId: true,
	tags: { select: { tagId: true } },
	_count: { select: { documents: { where: { deletedAt: null } } } }
} satisfies Prisma.FolderSelect;

type FolderRow = Prisma.FolderGetPayload<{ select: typeof folderSelect }>;

function summary(f: FolderRow): FolderSummary {
	return {
		id: f.id,
		name: f.name,
		description: f.description,
		icon: f.icon,
		color: f.color,
		imageId: f.imageId,
		imageUrl: f.imageId ? imageUrl(f.imageId) : null,
		tagIds: f.tags.map((t) => t.tagId),
		documents: f._count.documents
	};
}

/** Mes dossiers, filtrés par tags (un dossier doit avoir TOUS les tags choisis). */
export async function listFolders(
	userId: string,
	opts: { tagIds?: string[]; sort?: FolderSort } = {}
): Promise<FolderSummary[]> {
	const tagIds = opts.tagIds ?? [];
	const rows = await prisma.folder.findMany({
		where: {
			userId,
			deletedAt: null,
			AND: tagIds.map((tagId) => ({ tags: { some: { tagId } } }))
		},
		select: folderSelect,
		orderBy: opts.sort === 'az' ? { name: 'asc' } : { openedAt: 'desc' }
	});
	const list = rows.map(summary);
	// Tri alphabétique à la française (accents, majuscules) plutôt que l'ordre binaire de la base
	if (opts.sort === 'az')
		list.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
	return list;
}

/** Un dossier (le mien), et on note qu'il vient d'être ouvert (tri « Récents »). */
/** `touch` : compte comme une ouverture (tri « Récents ») ; pas pour la copie hors ligne. */
export async function openFolder(
	userId: string,
	id: string,
	touch = true
): Promise<FolderSummary | null> {
	const f = await prisma.folder.findFirst({
		where: { id, userId, deletedAt: null },
		select: folderSelect
	});
	if (!f) return null;
	if (touch) await prisma.folder.update({ where: { id }, data: { openedAt: new Date() } });
	return summary(f);
}

/** Vérifie que les tags appartiennent bien à l'utilisateur. */
async function ownTags(userId: string, tagIds: string[]) {
	const ids = [...new Set(tagIds)];
	if (!ids.length) return [];
	const n = await prisma.tag.count({ where: { userId, id: { in: ids } } });
	if (n !== ids.length) throw new DomainError(400, 'Tag introuvable, recharge la page');
	return ids;
}

export async function createFolder(userId: string, d: FolderInput): Promise<FolderSummary> {
	if ((await prisma.folder.count({ where: { userId } })) >= MAX_FOLDERS)
		throw new DomainError(409, 'Trop de dossiers sur ce compte');
	const [tagIds, imageId] = await Promise.all([
		ownTags(userId, d.tagIds),
		ownImage(userId, d.imageId, 'FOLDER')
	]);
	const f = await prisma.folder.create({
		data: {
			userId,
			name: d.name,
			description: d.description,
			icon: d.icon,
			color: d.color,
			imageId,
			tags: { create: tagIds.map((tagId) => ({ tagId })) }
		},
		select: folderSelect
	});
	return summary(f);
}

export async function updateFolder(userId: string, id: string, d: FolderInput) {
	const old = await prisma.folder.findFirst({
		where: { id, userId, deletedAt: null },
		select: { imageId: true }
	});
	if (!old) throw new DomainError(404, 'Dossier introuvable');
	const tagIds = await ownTags(userId, d.tagIds);
	const imageId =
		d.imageId === undefined ? old.imageId : await ownImage(userId, d.imageId, 'FOLDER');
	await prisma.$transaction([
		prisma.folder.update({
			where: { id },
			data: { name: d.name, description: d.description, icon: d.icon, color: d.color, imageId }
		}),
		prisma.folderTag.deleteMany({ where: { folderId: id } }),
		prisma.folderTag.createMany({ data: tagIds.map((tagId) => ({ folderId: id, tagId })) })
	]);
	if (old.imageId && old.imageId !== imageId) await dropImage(userId, old.imageId);
}

/** À la corbeille (30 jours) : ses documents y partent avec lui et reviennent avec lui. */
export async function deleteFolder(userId: string, id: string) {
	const r = await prisma.folder.updateMany({
		where: { id, userId, deletedAt: null },
		data: { deletedAt: new Date() }
	});
	if (!r.count) throw new DomainError(404, 'Dossier introuvable');
	await purgeDeleted().catch(() => {}); // attendu : Vercel gèle ce qui tourne après la réponse
}

/** Tous mes dossiers (nom seulement) : choix du dossier de destination quand on déplace un document. */
export const folderNames = (userId: string) =>
	prisma.folder.findMany({
		where: { userId, deletedAt: null },
		select: { id: true, name: true },
		orderBy: { name: 'asc' }
	});

export const countFolders = (userId: string) =>
	prisma.folder.count({ where: { userId, deletedAt: null } });

// ---------------------------------------------------------------- Tags

export async function listTags(userId: string): Promise<TagSummary[]> {
	const rows = await prisma.tag.findMany({
		where: { userId },
		select: {
			id: true,
			name: true,
			color: true,
			_count: { select: { folders: { where: { folder: { deletedAt: null } } } } }
		}
	});
	return rows
		.map((t) => ({ id: t.id, name: t.name, color: t.color, folders: t._count.folders }))
		.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

const tagTaken = () => new DomainError(409, 'Tu as déjà un tag avec ce nom');

export async function createTag(userId: string, d: TagInput): Promise<TagSummary> {
	if ((await prisma.tag.count({ where: { userId } })) >= MAX_TAGS)
		throw new DomainError(409, 'Trop de tags sur ce compte');
	try {
		const t = await prisma.tag.create({
			data: { userId, name: d.name, color: d.color },
			select: { id: true, name: true, color: true }
		});
		return { ...t, folders: 0 };
	} catch (e) {
		if (isUniqueViolation(e)) throw tagTaken();
		throw e;
	}
}

export async function updateTag(userId: string, id: string, d: TagInput) {
	try {
		const r = await prisma.tag.updateMany({ where: { id, userId }, data: d });
		if (!r.count) throw new DomainError(404, 'Tag introuvable');
	} catch (e) {
		if (isUniqueViolation(e)) throw tagTaken();
		throw e;
	}
}

/** Supprime un tag : il est retiré des dossiers, les dossiers restent. */
export async function deleteTag(userId: string, id: string) {
	const r = await prisma.tag.deleteMany({ where: { id, userId } });
	if (!r.count) throw new DomainError(404, 'Tag introuvable');
}
