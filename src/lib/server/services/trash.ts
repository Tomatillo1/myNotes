/**
 * Corbeille d'un compte. Un dossier jeté emporte ses documents (ils ne sont pas marqués un par
 * un : ils reviennent avec lui). Un document jeté seul s'affiche tant que son dossier existe.
 */
import { DomainError } from '$lib/server/errors';
import { dropImage } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import { trashLimit, type TrashItem } from '$lib/trash';

const inTrash = () => ({ gt: trashLimit() });

export async function listTrash(userId: string): Promise<TrashItem[]> {
	const [folders, docs] = await Promise.all([
		prisma.folder.findMany({
			where: { userId, deletedAt: inTrash() },
			select: {
				id: true,
				name: true,
				color: true,
				icon: true,
				deletedAt: true,
				_count: { select: { documents: { where: { deletedAt: null } } } }
			}
		}),
		prisma.document.findMany({
			where: { userId, deletedAt: inTrash(), folder: { deletedAt: null } },
			select: {
				id: true,
				title: true,
				type: true,
				deletedAt: true,
				folder: { select: { name: true } }
			}
		})
	]);
	return [
		...folders.map((f) => ({
			kind: 'dossier' as const,
			id: f.id,
			title: f.name,
			docType: null,
			folderName: '',
			color: f.color,
			icon: f.icon,
			documents: f._count.documents,
			deletedAt: f.deletedAt!.toISOString()
		})),
		...docs.map((d) => ({
			kind: 'document' as const,
			id: d.id,
			title: d.title,
			docType: d.type,
			folderName: d.folder.name,
			color: '',
			icon: '',
			documents: 0,
			deletedAt: d.deletedAt!.toISOString()
		}))
	].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function countTrash(userId: string) {
	const [f, d] = await Promise.all([
		prisma.folder.count({ where: { userId, deletedAt: inTrash() } }),
		prisma.document.count({
			where: { userId, deletedAt: inTrash(), folder: { deletedAt: null } }
		})
	]);
	return f + d;
}

export async function restoreFolder(userId: string, id: string) {
	const r = await prisma.folder.updateMany({
		where: { id, userId, deletedAt: { not: null } },
		data: { deletedAt: null }
	});
	if (!r.count) throw new DomainError(404, 'Dossier introuvable');
}

export async function restoreDocument(userId: string, id: string) {
	const d = await prisma.document.findFirst({
		where: { id, userId, deletedAt: { not: null } },
		select: { folder: { select: { deletedAt: true } } }
	});
	if (!d) throw new DomainError(404, 'Document introuvable');
	if (d.folder.deletedAt) throw new DomainError(409, 'Remets d’abord son dossier');
	await prisma.document.update({ where: { id }, data: { deletedAt: null } });
}

/** Efface pour de bon des éléments DÉJÀ dans la corbeille, avec leurs photos. */
async function erase(where: { userId?: string; id?: string; deletedAt: object }) {
	const [folders, docs] = await Promise.all([
		prisma.folder.findMany({ where, select: { id: true, userId: true, imageId: true } }),
		prisma.document.findMany({
			where: { OR: [where, { folder: where }] },
			select: {
				id: true,
				userId: true,
				imageId: true,
				people: { where: { imageId: { not: null } }, select: { imageId: true } },
				relNodes: { where: { imageId: { not: null } }, select: { imageId: true } }
			}
		})
	]);
	if (!folders.length && !docs.length) return 0;
	const images = [
		...folders.map((f) => ({ userId: f.userId, id: f.imageId })),
		...docs.flatMap((d) =>
			[d.imageId, ...[...d.people, ...d.relNodes].map((x) => x.imageId)].map((id) => ({
				userId: d.userId,
				id
			}))
		)
	].filter((x) => x.id);
	// « deletedAt » revérifié ici : un élément remis entre-temps n'est pas effacé
	await prisma.$transaction([
		prisma.document.deleteMany({
			where: { id: { in: docs.map((d) => d.id) }, OR: [where, { folder: where }] }
		}),
		prisma.folder.deleteMany({ where: { AND: [where, { id: { in: folders.map((f) => f.id) } }] } })
	]);
	for (const im of images) await dropImage(im.userId, im.id);
	return folders.length + docs.length;
}

/** Un seul élément, sans attendre les 30 jours. */
export async function eraseOne(userId: string, id: string) {
	if (!(await erase({ userId, id, deletedAt: { not: null } })))
		throw new DomainError(404, 'Déjà effacé');
}
export const emptyTrash = (userId: string) => erase({ userId, deletedAt: { not: null } });

/** Ménage de tous les comptes : ce qui est dans la corbeille depuis plus de 30 jours. */
export const purgeDeleted = () => erase({ deletedAt: { lte: trashLimit() } });
