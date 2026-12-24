/**
 * Document Relations : bulles, types de lien, liens. Chaque modification renvoie le dessin entier
 * (quelques dizaines de bulles : plus simple et toujours juste), sauf les déplacements.
 */
import type { Prisma } from '../../../../generated/client';
import { prisma } from '$lib/server/prisma';
import { DomainError } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import {
	MAX_LINKS,
	MAX_NODES,
	MAX_TYPES,
	linkIssue,
	placeNew,
	type Graph,
	type LinkArrow,
	type LinkStyle
} from '$lib/relations';

type Tx = Prisma.TransactionClient;
export type NodeInput = {
	name: string;
	description?: string;
	color?: string;
	imageId?: string | null;
	x?: number;
	y?: number;
};
export type TypeInput = { name: string; color: string; style: LinkStyle; arrow: LinkArrow };
export type LinkInput = { from: string; to: string; typeId: string; note?: string };

async function ownDoc(userId: string, docId: string) {
	const d = await prisma.document.findFirst({
		where: { id: docId, userId, type: 'RELATIONS', deletedAt: null, folder: { deletedAt: null } },
		select: { id: true }
	});
	if (!d) throw new DomainError(404, 'Document introuvable');
}

export async function getGraph(docId: string, db: Tx | typeof prisma = prisma): Promise<Graph> {
	const [nodes, types, links] = await Promise.all([
		db.relNode.findMany({ where: { documentId: docId }, orderBy: { createdAt: 'asc' } }),
		db.relType.findMany({ where: { documentId: docId }, orderBy: { createdAt: 'asc' } }),
		db.relLink.findMany({ where: { from: { documentId: docId } }, orderBy: { createdAt: 'asc' } })
	]);
	return {
		nodes: nodes.map((n) => ({
			id: n.id,
			name: n.name,
			description: n.description,
			color: n.color,
			photo: n.imageId ? imageUrl(n.imageId) : null,
			x: n.x,
			y: n.y
		})),
		types: types.map((t) => ({
			id: t.id,
			name: t.name,
			color: t.color,
			style: t.style,
			arrow: t.arrow
		})),
		links: links.map((l) => ({
			id: l.id,
			from: l.fromId,
			to: l.toId,
			typeId: l.typeId,
			note: l.note
		}))
	};
}

/** Texte de la liste du dossier et de la recherche : « 4 bulles : Philippe IV, Nogaret… ». */
async function touch(tx: Tx, docId: string) {
	const nodes = await tx.relNode.findMany({
		where: { documentId: docId },
		select: { name: true, description: true },
		orderBy: { createdAt: 'asc' }
	});
	const n = nodes.length;
	const head = n ? `${n} bulle${n > 1 ? 's' : ''} : ` : '';
	const plain =
		head + nodes.map((x) => [x.name, x.description].filter(Boolean).join(' ')).join(', ');
	await tx.document.update({ where: { id: docId }, data: { plain: plain.slice(0, 100_000) } });
}

async function createLink(tx: Tx, docId: string, l: LinkInput) {
	const g = await getGraph(docId, tx);
	if (!g.nodes.some((n) => n.id === l.from) || !g.nodes.some((n) => n.id === l.to))
		throw new DomainError(404, 'Bulle introuvable');
	if (g.links.length >= MAX_LINKS) throw new DomainError(409, `${MAX_LINKS} liens au plus`);
	const issue = linkIssue(g, l.from, l.to, l.typeId);
	if (issue) throw new DomainError(400, issue);
	await tx.relLink.create({
		data: { fromId: l.from, toId: l.to, typeId: l.typeId, note: l.note?.trim() ?? '' }
	});
}

/**
 * Nouvelle bulle, éventuellement reliée tout de suite à une bulle existante (`link.other`,
 * sens `out` = nouvelle → autre). Placée près de la bulle liée si pas de position donnée.
 */
export async function addNode(
	userId: string,
	docId: string,
	d: {
		node: NodeInput;
		link?: { other: string; typeId: string; note?: string; out?: boolean };
	}
): Promise<{ graph: Graph; id: string }> {
	await ownDoc(userId, docId);
	const imageId = d.node.imageId ? await ownImage(userId, d.node.imageId, 'PERSON') : null;
	const id = await prisma.$transaction(async (tx) => {
		const g = await getGraph(docId, tx);
		if (g.nodes.length >= MAX_NODES) throw new DomainError(409, `${MAX_NODES} bulles au plus`);
		const pos =
			d.node.x !== undefined && d.node.y !== undefined
				? { x: d.node.x, y: d.node.y }
				: placeNew(g, d.link?.other);
		const row = await tx.relNode.create({
			data: {
				documentId: docId,
				name: d.node.name.trim(),
				description: d.node.description?.trim() ?? '',
				color: d.node.color ?? 'ardoise',
				imageId,
				...pos
			},
			select: { id: true }
		});
		if (d.link) {
			const out = d.link.out !== false;
			await createLink(tx, docId, {
				from: out ? row.id : d.link.other,
				to: out ? d.link.other : row.id,
				typeId: d.link.typeId,
				note: d.link.note
			});
		}
		await touch(tx, docId);
		return row.id;
	});
	return { graph: await getGraph(docId), id };
}

export async function updateNode(userId: string, docId: string, id: string, p: Partial<NodeInput>) {
	await ownDoc(userId, docId);
	const old = await prisma.relNode.findFirst({
		where: { id, documentId: docId },
		select: { imageId: true }
	});
	if (!old) throw new DomainError(404, 'Bulle introuvable');
	const imageId =
		p.imageId === undefined
			? undefined
			: p.imageId
				? await ownImage(userId, p.imageId, 'PERSON')
				: null;
	await prisma.$transaction(async (tx) => {
		await tx.relNode.update({
			where: { id },
			data: {
				...(p.name !== undefined && { name: p.name.trim() }),
				...(p.description !== undefined && { description: p.description.trim() }),
				...(p.color && { color: p.color }),
				...(imageId !== undefined && { imageId }),
				...(p.x !== undefined && { x: p.x }),
				...(p.y !== undefined && { y: p.y })
			}
		});
		if (p.name !== undefined || p.description !== undefined) await touch(tx, docId);
	});
	if (imageId !== undefined && old.imageId && old.imageId !== imageId)
		await dropImage(userId, old.imageId);
	return getGraph(docId);
}

/** Déplacements (une bulle glissée, ou « Ranger » : toutes). Ne renvoie rien. */
export async function movNodes(
	userId: string,
	docId: string,
	moves: { id: string; x: number; y: number }[]
) {
	await ownDoc(userId, docId);
	await prisma.$transaction(
		moves.map((m) =>
			prisma.relNode.updateMany({
				where: { id: m.id, documentId: docId },
				data: { x: m.x, y: m.y }
			})
		)
	);
	return null;
}

export async function deleteNode(userId: string, docId: string, id: string) {
	await ownDoc(userId, docId);
	const old = await prisma.relNode.findFirst({
		where: { id, documentId: docId },
		select: { imageId: true }
	});
	if (!old) throw new DomainError(404, 'Bulle introuvable');
	await prisma.$transaction(async (tx) => {
		await tx.relNode.delete({ where: { id } });
		await touch(tx, docId);
	});
	if (old.imageId) await dropImage(userId, old.imageId);
	return getGraph(docId);
}

export async function addType(userId: string, docId: string, t: TypeInput) {
	await ownDoc(userId, docId);
	const n = await prisma.relType.count({ where: { documentId: docId } });
	if (n >= MAX_TYPES) throw new DomainError(409, `${MAX_TYPES} types de lien au plus`);
	const row = await prisma.relType.create({
		data: { documentId: docId, ...t, name: t.name.trim() },
		select: { id: true }
	});
	return { graph: await getGraph(docId), id: row.id };
}

export async function updateType(userId: string, docId: string, id: string, t: Partial<TypeInput>) {
	await ownDoc(userId, docId);
	const r = await prisma.relType.updateMany({
		where: { id, documentId: docId },
		data: { ...t, ...(t.name !== undefined && { name: t.name.trim() }) }
	});
	if (!r.count) throw new DomainError(404, 'Type introuvable');
	return getGraph(docId);
}

/** Supprime un type de lien et tous ses liens (la feuille prévient avant). */
export async function deleteType(userId: string, docId: string, id: string) {
	await ownDoc(userId, docId);
	const r = await prisma.relType.deleteMany({ where: { id, documentId: docId } });
	if (!r.count) throw new DomainError(404, 'Type introuvable');
	return getGraph(docId);
}

export async function addLink(userId: string, docId: string, l: LinkInput) {
	await ownDoc(userId, docId);
	await prisma.$transaction((tx) => createLink(tx, docId, l));
	return getGraph(docId);
}

/** Modifie un lien : type, note, sens (inverser = échanger from / to). */
export async function updateLink(
	userId: string,
	docId: string,
	id: string,
	p: { typeId?: string; note?: string; swap?: boolean }
) {
	await ownDoc(userId, docId);
	await prisma.$transaction(async (tx) => {
		const g = await getGraph(docId, tx);
		const l = g.links.find((x) => x.id === id);
		if (!l) throw new DomainError(404, 'Lien introuvable');
		const from = p.swap ? l.to : l.from;
		const to = p.swap ? l.from : l.to;
		const typeId = p.typeId ?? l.typeId;
		const issue = linkIssue(g, from, to, typeId, id);
		if (issue) throw new DomainError(400, issue);
		await tx.relLink.update({
			where: { id },
			data: { fromId: from, toId: to, typeId, ...(p.note !== undefined && { note: p.note.trim() }) }
		});
	});
	return getGraph(docId);
}

export async function deleteLink(userId: string, docId: string, id: string) {
	await ownDoc(userId, docId);
	const r = await prisma.relLink.deleteMany({ where: { id, from: { documentId: docId } } });
	if (!r.count) throw new DomainError(404, 'Lien introuvable');
	return getGraph(docId);
}
