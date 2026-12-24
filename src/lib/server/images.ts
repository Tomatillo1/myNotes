/**
 * Photos des utilisateurs : images de dossier (puis documents Image et portraits aux étapes
 * suivantes). Stockées en base (table Image), en WebP, visibles par leur auteur seulement.
 */
import sharp from 'sharp';
export type ImageKind = 'FOLDER' | 'DOCUMENT' | 'PERSON';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';

export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(['jpeg', 'png', 'webp', 'heif']);

/** Taille de sortie par usage (le navigateur a déjà recadré ; on borne et on réencode). */
const SIZES: Record<ImageKind, { w: number; h: number; fit: 'cover' | 'inside'; q: number }> = {
	FOLDER: { w: 1200, h: 900, fit: 'cover', q: 80 }, // bannière et vignettes 4:3
	DOCUMENT: { w: 2000, h: 2000, fit: 'inside', q: 78 }, // carte ou tableau lisible, pas recadré
	PERSON: { w: 400, h: 400, fit: 'cover', q: 80 }
};

/** Nombre maximum de photos par compte (garde-fou de place en base). */
const MAX_PER_USER = 2000;

export const imageUrl = (id: string) => `/images/${id}`;
export const IMAGE_URL_RE = /^\/images\/([a-z0-9]{20,32})$/;

/** Valide, réoriente, redimensionne et réencode en WebP (supprime EXIF / position GPS). */
export async function processImage(file: File, kind: ImageKind) {
	if (!(file instanceof File) || file.size === 0) throw new DomainError(400, 'Aucune image reçue');
	if (file.size > IMAGE_MAX_BYTES) throw new DomainError(400, 'Image trop lourde (8 Mo maximum)');
	const input = Buffer.from(await file.arrayBuffer());
	let format: string | undefined;
	try {
		const meta = await sharp(input, { limitInputPixels: 50_000_000 }).metadata();
		format = meta.format;
		if (!meta.width || !meta.height) throw new Error('dimensions');
	} catch {
		throw new DomainError(400, 'Fichier image illisible');
	}
	if (!format || !ALLOWED.has(format))
		throw new DomainError(400, 'Formats acceptés : JPEG, PNG, WebP ou HEIC');
	const s = SIZES[kind];
	const { data, info } = await sharp(input, { limitInputPixels: 50_000_000 })
		.rotate()
		.resize(s.w, s.h, { fit: s.fit, withoutEnlargement: s.fit === 'inside' })
		.webp({ quality: s.q })
		.toBuffer({ resolveWithObject: true });
	return { data: new Uint8Array(data), width: info.width, height: info.height };
}

export async function saveImage(userId: string, file: File, kind: ImageKind) {
	const n = await prisma.image.count({ where: { userId } });
	if (n >= MAX_PER_USER) {
		await purgeOrphans(userId, 0);
		if ((await prisma.image.count({ where: { userId } })) >= MAX_PER_USER)
			throw new DomainError(409, 'Trop de photos sur ce compte');
	}
	const img = await processImage(file, kind);
	const row = await prisma.image.create({
		data: { userId, kind, mime: 'image/webp', ...img },
		select: { id: true, width: true, height: true }
	});
	// Ménage : photos envoyées puis abandonnées (formulaire fermé sans enregistrer)
	await purgeOrphans(userId).catch(() => {});
	return { ...row, url: imageUrl(row.id) };
}

/** Vérifie qu'une photo appartient à l'utilisateur et est du bon type ; renvoie son id (ou null). */
export async function ownImage(userId: string, id: string | null | undefined, kind: ImageKind) {
	if (!id) return null;
	const row = await prisma.image.findFirst({ where: { id, userId, kind }, select: { id: true } });
	if (!row) throw new DomainError(400, 'Photo introuvable, renvoie-la');
	return row.id;
}

/** Supprime une photo remplacée (si elle n'est plus utilisée nulle part). */
export async function dropImage(userId: string, id: string | null | undefined) {
	if (!id) return;
	const used = await Promise.all([
		prisma.folder.count({ where: { imageId: id } }),
		prisma.document.count({ where: { imageId: id } }),
		prisma.person.count({ where: { imageId: id } }),
		prisma.relNode.count({ where: { imageId: id } })
	]);
	if (used.every((n) => n === 0)) await prisma.image.deleteMany({ where: { id, userId } });
}

/** Photos jamais rattachées à un dossier ou un document depuis plus de `hours` heures (formulaire abandonné). */
export async function purgeOrphans(userId: string, hours = 24) {
	await prisma.$executeRaw`
		DELETE FROM "Image" i
		WHERE i."userId" = ${userId}
		  AND i."createdAt" < now() - make_interval(hours => ${hours}::int)
		  AND NOT EXISTS (SELECT 1 FROM "Folder" f WHERE f."imageId" = i.id)
		  AND NOT EXISTS (SELECT 1 FROM "Document" d WHERE d."imageId" = i.id)
		  AND NOT EXISTS (SELECT 1 FROM "Person" p WHERE p."imageId" = i.id)
		  AND NOT EXISTS (SELECT 1 FROM "RelNode" n WHERE n."imageId" = i.id)`;
}

/** Lecture : une photo n'est visible que par son auteur (pas de partage dans myNotes). */
export async function readImage(userId: string, id: string) {
	const row = await prisma.image.findUnique({
		where: { id },
		select: { userId: true, kind: true, data: true, mime: true }
	});
	return row && row.userId === userId ? row : null;
}
