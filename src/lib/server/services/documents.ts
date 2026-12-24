/**
 * Documents d'un dossier. Chaque fonction filtre par userId : on ne touche jamais aux
 * documents d'un autre compte.
 */
import { prisma } from '$lib/server/prisma';
import { DomainError } from '$lib/server/errors';
import { cleanHtml, toPlain } from '$lib/server/html';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import { purgeDeleted } from '$lib/server/services/trash';
import {
	DOC_ORDER,
	type DocDetail,
	type DocSort,
	type DocSummary,
	type DocType
} from '$lib/documents';

const MAX_PER_FOLDER = 2000;
const EXCERPT = 140;

type Row = {
	id: string;
	type: DocType;
	title: string;
	plain: string;
	caption: string;
	imageId: string | null;
	updatedAt: Date;
};
const rowSelect = {
	id: true,
	type: true,
	title: true,
	plain: true,
	caption: true,
	imageId: true,
	updatedAt: true
} as const;

const summary = (d: Row): DocSummary => ({
	id: d.id,
	type: d.type,
	title: d.title,
	excerpt: (d.type === 'IMAGE' ? d.caption : d.plain).slice(0, EXCERPT),
	thumb: d.imageId ? `${imageUrl(d.imageId)}?mini` : null,
	updatedAt: d.updatedAt.toISOString()
});

async function ownFolder(userId: string, folderId: string) {
	const f = await prisma.folder.findFirst({
		where: { id: folderId, userId, deletedAt: null },
		select: { id: true }
	});
	if (!f) throw new DomainError(404, 'Dossier introuvable');
}

export async function listDocuments(userId: string, folderId: string, sort: DocSort = 'recents') {
	const rows = await prisma.document.findMany({
		where: { userId, folderId, deletedAt: null },
		select: rowSelect,
		orderBy: { updatedAt: 'desc' }
	});
	const list = rows.map(summary);
	const byTitle = (a: DocSummary, b: DocSummary) =>
		a.title.localeCompare(b.title, 'fr', { sensitivity: 'base', numeric: true });
	if (sort === 'az') list.sort(byTitle);
	if (sort === 'type')
		list.sort((a, b) => DOC_ORDER.indexOf(a.type) - DOC_ORDER.indexOf(b.type) || byTitle(a, b));
	return list;
}

export async function getDocument(userId: string, id: string): Promise<DocDetail | null> {
	const d = await prisma.document.findFirst({
		where: { id, userId, deletedAt: null, folder: { deletedAt: null } },
		select: { ...rowSelect, folderId: true, content: true }
	});
	if (!d) return null;
	return {
		...summary(d),
		folderId: d.folderId,
		content: d.content,
		caption: d.caption,
		imageUrl: d.imageId ? imageUrl(d.imageId) : null
	};
}

async function checkRoom(folderId: string, add = 1) {
	const n = await prisma.document.count({ where: { folderId, deletedAt: null } });
	if (n + add > MAX_PER_FOLDER) throw new DomainError(409, 'Trop de documents dans ce dossier');
}

export async function createText(
	userId: string,
	folderId: string,
	d: { title?: string; html?: string } = {}
) {
	await ownFolder(userId, folderId);
	await checkRoom(folderId);
	const content = cleanHtml(d.html ?? '');
	const doc = await prisma.document.create({
		data: {
			userId,
			folderId,
			type: 'TEXTE',
			title: d.title?.trim() || 'Sans titre',
			content,
			plain: toPlain(content)
		},
		select: rowSelect
	});
	return summary(doc);
}

export async function createImage(
	userId: string,
	folderId: string,
	imageId: string,
	title?: string,
	caption?: string
) {
	await ownFolder(userId, folderId);
	await checkRoom(folderId);
	const img = await ownImage(userId, imageId, 'DOCUMENT');
	const doc = await prisma.document.create({
		data: {
			userId,
			folderId,
			type: 'IMAGE',
			title: title?.trim() || 'Sans titre',
			caption: caption?.trim() ?? '',
			imageId: img
		},
		select: rowSelect
	});
	return summary(doc);
}

/** Nouvel arbre, document Relations ou Carte, vide : la page propose d'ajouter la suite. */
export async function createTree(
	userId: string,
	folderId: string,
	title?: string,
	type: 'ARBRE' | 'RELATIONS' | 'CARTE' = 'ARBRE'
) {
	await ownFolder(userId, folderId);
	await checkRoom(folderId);
	const doc = await prisma.document.create({
		data: { userId, folderId, type, title: title?.trim() || 'Sans titre' },
		select: rowSelect
	});
	return summary(doc);
}

export type DocPatch = {
	title?: string;
	content?: string;
	caption?: string;
	imageId?: string;
	folderId?: string;
};

/** Modifie un document (enregistrement automatique pendant la frappe). */
export async function updateDocument(
	userId: string,
	id: string,
	p: DocPatch,
	/** API : `updatedAt` lu avant de modifier ; refusé si le document a changé depuis */
	version?: string
) {
	const old = await prisma.document.findFirst({
		where: { id, userId, deletedAt: null, folder: { deletedAt: null } },
		select: { imageId: true, type: true, folderId: true }
	});
	if (!old) throw new DomainError(404, 'Document introuvable');
	const data: Record<string, unknown> = {};
	if (p.title !== undefined) data.title = p.title.trim() || 'Sans titre';
	if (p.content !== undefined && old.type === 'TEXTE') {
		data.content = cleanHtml(p.content);
		data.plain = toPlain(data.content as string);
	}
	if (p.caption !== undefined) data.caption = p.caption;
	if (p.imageId !== undefined && old.type === 'IMAGE')
		data.imageId = await ownImage(userId, p.imageId, 'DOCUMENT');
	if (p.folderId !== undefined && p.folderId !== old.folderId) {
		await ownFolder(userId, p.folderId);
		await checkRoom(p.folderId);
		data.folderId = p.folderId;
	}
	if (version !== undefined) {
		const r = await prisma.document.updateMany({
			where: { id, updatedAt: new Date(version) },
			data
		});
		if (!r.count) throw new DomainError(409, 'Le document a changé entre-temps : relis-le');
	}
	const d =
		version !== undefined
			? await prisma.document.findUniqueOrThrow({ where: { id }, select: { updatedAt: true } })
			: await prisma.document.update({ where: { id }, data, select: { updatedAt: true } });
	if (data.imageId && old.imageId && old.imageId !== data.imageId)
		await dropImage(userId, old.imageId);
	return { updatedAt: d.updatedAt.toISOString() };
}

/** Ajoute à la fin d'un texte, en une seule écriture : ce qui est déjà là n'est pas touché. */
export async function appendText(userId: string, id: string, html: string) {
	const add = cleanHtml(html);
	const plain = toPlain(add);
	if (!plain) throw new DomainError(400, 'Rien à ajouter');
	const n = await prisma.$executeRaw`
		UPDATE "Document" d SET "content" = d."content" || ${add},
			"plain" = trim(d."plain" || ' ' || ${plain}), "updatedAt" = now()
		FROM "Folder" f
		WHERE d."id" = ${id} AND d."userId" = ${userId} AND d."type" = 'TEXTE'
			AND d."deletedAt" IS NULL AND f."id" = d."folderId" AND f."deletedAt" IS NULL
			AND length(d."content") + ${add.length}::int <= 300000`;
	if (!n) throw new DomainError(404, 'Texte introuvable, ou trop long pour y ajouter');
	return getDocument(userId, id);
}

/** À la corbeille (30 jours) ; le toast « Annuler » ou la corbeille peuvent le remettre. */
export async function deleteDocument(userId: string, id: string) {
	const r = await prisma.document.updateMany({
		where: { id, userId, deletedAt: null, folder: { deletedAt: null } },
		data: { deletedAt: new Date() }
	});
	if (!r.count) throw new DomainError(404, 'Document introuvable');
	// Ménage au passage (le cron hebdomadaire s'occupe du reste)
	await purgeDeleted().catch(() => {}); // attendu : Vercel gèle ce qui tourne après la réponse
}
