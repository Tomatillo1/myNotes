/**
 * Arbre généalogique : personnes, liens parent / enfant / époux, familles. Chaque modification
 * renvoie l'arbre entier (quelques dizaines de personnes : plus simple et toujours juste).
 */
import type { Prisma } from '../../../../generated/client';
import { prisma } from '$lib/server/prisma';
import { DomainError } from '$lib/server/errors';
import { dropImage, imageUrl, ownImage } from '$lib/server/images';
import {
	MAX_FAMILIES,
	MAX_PEOPLE,
	linkProblem,
	type Gender,
	type RelKind,
	type Tree,
	type TreePerson
} from '$lib/tree';

export type PersonInput = {
	name: string;
	gender: Gender;
	title?: string;
	born?: string;
	died?: string;
	description?: string;
	imageId?: string | null;
	familyId?: string | null;
};
type Rel = { kind: RelKind; of: string; otherParentId?: string | null };
type Tx = Prisma.TransactionClient;

async function ownTree(userId: string, docId: string) {
	const d = await prisma.document.findFirst({
		where: { id: docId, userId, type: 'ARBRE', deletedAt: null, folder: { deletedAt: null } },
		select: { id: true }
	});
	if (!d) throw new DomainError(404, 'Arbre introuvable');
}

export async function getTree(docId: string, db: Tx | typeof prisma = prisma): Promise<Tree> {
	const [people, families, parentLinks, spouses] = await Promise.all([
		db.person.findMany({ where: { documentId: docId }, orderBy: { createdAt: 'asc' } }),
		db.family.findMany({
			where: { documentId: docId },
			select: { id: true, name: true, color: true },
			orderBy: { createdAt: 'asc' }
		}),
		db.parentLink.findMany({ where: { child: { documentId: docId } } }),
		db.spouse.findMany({ where: { a: { documentId: docId } }, orderBy: { createdAt: 'asc' } })
	]);
	const map = new Map<string, TreePerson>(
		people.map((p) => [
			p.id,
			{
				id: p.id,
				name: p.name,
				gender: p.gender,
				title: p.title,
				born: p.born,
				died: p.died,
				description: p.description,
				photo: p.imageId ? imageUrl(p.imageId) : null,
				familyId: p.familyId,
				parents: [],
				spouses: [],
				children: []
			}
		])
	);
	for (const l of parentLinks) {
		map.get(l.childId)?.parents.push(l.parentId);
		map.get(l.parentId)?.children.push(l.childId);
	}
	for (const s of spouses) {
		map.get(s.aId)?.spouses.push(s.bId);
		map.get(s.bId)?.spouses.push(s.aId);
	}
	return { people: [...map.values()], families };
}

/** Texte de la liste du dossier et de la recherche : « 3 personnes : Louis X, … ». */
async function touch(tx: Tx, docId: string) {
	const people = await tx.person.findMany({
		where: { documentId: docId },
		select: { name: true, title: true, description: true },
		orderBy: { createdAt: 'asc' }
	});
	const n = people.length;
	const head = n ? `${n} personne${n > 1 ? 's' : ''} : ` : '';
	const plain =
		head + people.map((p) => [p.name, p.title, p.description].filter(Boolean).join(' ')).join(', ');
	await tx.document.update({ where: { id: docId }, data: { plain: plain.slice(0, 100_000) } });
}

async function checkFamily(tx: Tx, docId: string, familyId: string | null | undefined) {
	if (!familyId) return familyId;
	const f = await tx.family.findFirst({
		where: { id: familyId, documentId: docId },
		select: { id: true }
	});
	if (!f) throw new DomainError(400, 'Famille introuvable');
	return familyId;
}

const pair = (a: string, b: string) => (a < b ? { aId: a, bId: b } : { aId: b, bId: a });

/** Crée le lien, après vérification sur l'arbre à jour. */
async function link(tx: Tx, docId: string, kind: RelKind, of: string, other: string) {
	const t = await getTree(docId, tx);
	const problem = linkProblem(t, kind, of, other);
	if (problem) throw new DomainError(400, problem);
	if (kind === 'parent') await tx.parentLink.create({ data: { childId: of, parentId: other } });
	if (kind === 'child') await tx.parentLink.create({ data: { childId: other, parentId: of } });
	if (kind === 'spouse') await tx.spouse.create({ data: pair(of, other) });
	return t;
}

/**
 * Ajoute une personne (nouvelle, ou déjà dans l'arbre avec `existingId`) et la relie à `rel.of`.
 * Parent ajouté à quelqu'un qui en a déjà un : les deux parents deviennent un couple.
 * Enfant : `otherParentId` = l'autre parent (un époux de `of`), ou null si inconnu.
 */
export async function addPerson(
	userId: string,
	docId: string,
	d: { person?: PersonInput; existingId?: string; rel?: Rel }
): Promise<{ tree: Tree; id: string }> {
	await ownTree(userId, docId);
	const imageId = d.person?.imageId ? await ownImage(userId, d.person.imageId, 'PERSON') : null;
	const id = await prisma.$transaction(async (tx) => {
		let id: string;
		if (d.existingId) {
			const p = await tx.person.findFirst({
				where: { id: d.existingId, documentId: docId },
				select: { id: true }
			});
			if (!p) throw new DomainError(404, 'Personne introuvable');
			id = p.id;
		} else {
			const n = await tx.person.count({ where: { documentId: docId } });
			if (n >= MAX_PEOPLE) throw new DomainError(409, `${MAX_PEOPLE} personnes au plus par arbre`);
			const p = d.person!;
			const created = await tx.person.create({
				data: {
					documentId: docId,
					name: p.name.trim(),
					gender: p.gender,
					title: p.title?.trim() ?? '',
					born: p.born?.trim() ?? '',
					died: p.died?.trim() ?? '',
					description: p.description?.trim() ?? '',
					imageId,
					familyId: await checkFamily(tx, docId, p.familyId)
				},
				select: { id: true }
			});
			id = created.id;
		}
		if (d.rel) {
			const { kind, of } = d.rel;
			const ofP = await tx.person.findFirst({
				where: { id: of, documentId: docId },
				select: { id: true }
			});
			if (!ofP) throw new DomainError(404, 'Personne introuvable');
			const before = await link(tx, docId, kind, of, id);
			const me = before.people.find((p) => p.id === of)!;
			if (kind === 'parent' && me.parents.length === 1) {
				const other = before.people.find((p) => p.id === me.parents[0])!;
				if (
					!other.spouses.includes(id) &&
					!other.parents.includes(id) &&
					!other.children.includes(id)
				)
					await tx.spouse.create({ data: pair(other.id, id) });
			}
			if (kind === 'child' && d.rel.otherParentId)
				await link(tx, docId, 'child', d.rel.otherParentId, id);
		}
		await touch(tx, docId);
		return id;
	});
	return { tree: await getTree(docId), id };
}

export async function updatePerson(
	userId: string,
	docId: string,
	personId: string,
	p: Partial<PersonInput>
): Promise<Tree> {
	await ownTree(userId, docId);
	const old = await prisma.person.findFirst({
		where: { id: personId, documentId: docId },
		select: { imageId: true }
	});
	if (!old) throw new DomainError(404, 'Personne introuvable');
	const data: Prisma.PersonUncheckedUpdateInput = {};
	for (const k of ['name', 'title', 'born', 'died', 'description'] as const)
		if (p[k] !== undefined) data[k] = p[k]!.trim();
	if (p.gender) data.gender = p.gender;
	if (p.imageId !== undefined) data.imageId = await ownImage(userId, p.imageId, 'PERSON');
	await prisma.$transaction(async (tx) => {
		if (p.familyId !== undefined) data.familyId = await checkFamily(tx, docId, p.familyId);
		await tx.person.update({ where: { id: personId }, data });
		await touch(tx, docId);
	});
	if (p.imageId !== undefined && old.imageId && old.imageId !== p.imageId)
		await dropImage(userId, old.imageId);
	return getTree(docId);
}

export async function deletePerson(userId: string, docId: string, personId: string): Promise<Tree> {
	await ownTree(userId, docId);
	const old = await prisma.person.findFirst({
		where: { id: personId, documentId: docId },
		select: { imageId: true }
	});
	if (!old) throw new DomainError(404, 'Personne introuvable');
	await prisma.$transaction(async (tx) => {
		await tx.person.delete({ where: { id: personId } });
		await touch(tx, docId);
	});
	if (old.imageId) await dropImage(userId, old.imageId);
	return getTree(docId);
}

/** Relie deux personnes déjà dans l'arbre. */
export async function addLink(
	userId: string,
	docId: string,
	kind: RelKind,
	of: string,
	other: string
) {
	await ownTree(userId, docId);
	await prisma.$transaction(async (tx) => {
		const n = await tx.person.count({ where: { id: { in: [of, other] }, documentId: docId } });
		if (n !== 2) throw new DomainError(404, 'Personne introuvable');
		await link(tx, docId, kind, of, other);
		await tx.document.update({ where: { id: docId }, data: { updatedAt: new Date() } });
	});
	return getTree(docId);
}

/** Retire un lien (erreur de saisie) ; les deux personnes restent. */
export async function removeLink(
	userId: string,
	docId: string,
	kind: RelKind,
	of: string,
	other: string
) {
	await ownTree(userId, docId);
	const inDoc = { documentId: docId };
	const r =
		kind === 'spouse'
			? await prisma.spouse.deleteMany({ where: { ...pair(of, other), a: inDoc } })
			: await prisma.parentLink.deleteMany({
					where:
						kind === 'parent'
							? { childId: of, parentId: other, child: inDoc }
							: { childId: other, parentId: of, child: inDoc }
				});
	if (!r.count) throw new DomainError(404, 'Lien introuvable');
	await prisma.document.update({ where: { id: docId }, data: { updatedAt: new Date() } });
	return getTree(docId);
}

export async function createFamily(
	userId: string,
	docId: string,
	f: { name: string; color: string }
) {
	await ownTree(userId, docId);
	const n = await prisma.family.count({ where: { documentId: docId } });
	if (n >= MAX_FAMILIES) throw new DomainError(409, `${MAX_FAMILIES} familles au plus par arbre`);
	const row = await prisma.family.create({
		data: { documentId: docId, name: f.name.trim(), color: f.color },
		select: { id: true }
	});
	return { tree: await getTree(docId), id: row.id };
}

export async function updateFamily(
	userId: string,
	docId: string,
	familyId: string,
	f: { name?: string; color?: string }
) {
	await ownTree(userId, docId);
	const r = await prisma.family.updateMany({
		where: { id: familyId, documentId: docId },
		data: {
			...(f.name !== undefined && { name: f.name.trim() }),
			...(f.color && { color: f.color })
		}
	});
	if (!r.count) throw new DomainError(404, 'Famille introuvable');
	return getTree(docId);
}

/** Supprime une famille : ses membres restent, sans famille. */
export async function deleteFamily(userId: string, docId: string, familyId: string) {
	await ownTree(userId, docId);
	const r = await prisma.family.deleteMany({ where: { id: familyId, documentId: docId } });
	if (!r.count) throw new DomainError(404, 'Famille introuvable');
	return getTree(docId);
}
