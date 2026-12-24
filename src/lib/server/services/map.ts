/** Document Carte : épingles. Chaque modification renvoie toutes les épingles à jour. */
import type { Prisma } from '../../../../generated/client';
import { MAX_PINS, type PinT } from '$lib/map';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';

type Tx = Prisma.TransactionClient;
export type PinInput = {
	name: string;
	note?: string;
	date?: string;
	color: string;
	lat: number;
	lng: number;
};

async function ownDoc(userId: string, docId: string) {
	const d = await prisma.document.findFirst({
		where: { id: docId, userId, type: 'CARTE', deletedAt: null, folder: { deletedAt: null } },
		select: { id: true }
	});
	if (!d) throw new DomainError(404, 'Carte introuvable');
}

/** Épingles dans l'ordre d'ajout. */
export function getPins(docId: string): Promise<PinT[]> {
	return prisma.pin.findMany({
		where: { documentId: docId },
		select: { id: true, name: true, note: true, date: true, color: true, lat: true, lng: true },
		orderBy: { createdAt: 'asc' }
	});
}

/** Texte de la liste du dossier et de la recherche : « 3 lieux : Paris 1314, … ». */
async function touch(tx: Tx, docId: string) {
	const pins = await tx.pin.findMany({
		where: { documentId: docId },
		select: { name: true, note: true, date: true },
		orderBy: { createdAt: 'asc' }
	});
	const n = pins.length;
	const head = n ? `${n} lieu${n > 1 ? 'x' : ''} : ` : '';
	const plain =
		head + pins.map((p) => [p.name, p.date, p.note].filter(Boolean).join(' ')).join(', ');
	await tx.document.update({ where: { id: docId }, data: { plain: plain.slice(0, 100_000) } });
}

export async function addPin(userId: string, docId: string, p: PinInput) {
	await ownDoc(userId, docId);
	const id = await prisma.$transaction(async (tx) => {
		if ((await tx.pin.count({ where: { documentId: docId } })) >= MAX_PINS)
			throw new DomainError(409, `${MAX_PINS} épingles au plus par carte`);
		const row = await tx.pin.create({ data: { documentId: docId, ...p }, select: { id: true } });
		await touch(tx, docId);
		return row.id;
	});
	return { pins: await getPins(docId), id };
}

export async function updatePin(userId: string, docId: string, id: string, p: Partial<PinInput>) {
	await ownDoc(userId, docId);
	await prisma.$transaction(async (tx) => {
		const r = await tx.pin.updateMany({ where: { id, documentId: docId }, data: p });
		if (!r.count) throw new DomainError(404, 'Épingle introuvable');
		await touch(tx, docId);
	});
	return getPins(docId);
}

export async function deletePin(userId: string, docId: string, id: string) {
	await ownDoc(userId, docId);
	await prisma.$transaction(async (tx) => {
		const r = await tx.pin.deleteMany({ where: { id, documentId: docId } });
		if (!r.count) throw new DomainError(404, 'Épingle introuvable');
		await touch(tx, docId);
	});
	return getPins(docId);
}
