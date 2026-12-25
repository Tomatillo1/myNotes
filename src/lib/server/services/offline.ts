/**
 * Copie hors ligne : liste de tout ce qu'un compte peut relire sans réseau, avec une empreinte par
 * page. L'appli ne retélécharge que les pages dont l'empreinte a changé.
 * L'empreinte vient du contenu lui-même (personnes, liens, épingles…), pas d'une date : une
 * modification ne peut pas passer inaperçue, d'où qu'elle vienne (appli, API, autre appareil).
 */
import { createHash } from 'node:crypto';
import { imageUrl } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import type { CopyList } from '$lib/offline-list';

const md5 = (...parts: unknown[]) =>
	createHash('md5').update(JSON.stringify(parts)).digest('hex').slice(0, 16);

type FolderRow = { id: string; opened: Date; v: string };
type DocRow = { id: string; folderId: string; v: string };
type ImageRow = { id: string; kind: string; bytes: number };

/** `salt` : version de l'appli et affichage choisi (la forme des pages en dépend). */
export async function copyList(userId: string, salt: string): Promise<CopyList> {
	const [user, tags, folders, docs, images, trash] = await Promise.all([
		prisma.user.findUniqueOrThrow({
			where: { id: userId },
			select: { username: true, email: true, theme: true, avatarUpdatedAt: true }
		}),
		prisma.tag.findMany({ where: { userId }, orderBy: { id: 'asc' } }),
		prisma.$queryRaw<FolderRow[]>`
			SELECT f."id", f."openedAt" AS opened, md5(concat_ws('|',
				f."name", f."description", f."icon", f."color", f."imageId",
				(SELECT string_agg(ft."tagId", ',' ORDER BY ft."tagId") FROM "FolderTag" ft
					WHERE ft."folderId" = f."id"),
				(SELECT string_agg(d."id" || d."updatedAt"::text, ',' ORDER BY d."id") FROM "Document" d
					WHERE d."folderId" = f."id" AND d."deletedAt" IS NULL))) AS v
			FROM "Folder" f WHERE f."userId" = ${userId} AND f."deletedAt" IS NULL
			ORDER BY f."openedAt" DESC`,
		prisma.$queryRaw<DocRow[]>`
			SELECT d."id", d."folderId", md5(concat_ws('|', d."updatedAt", f."name",
				(SELECT string_agg(x::text, '' ORDER BY x."id") FROM "Family" x WHERE x."documentId" = d."id"),
				(SELECT string_agg(x::text, '' ORDER BY x."id") FROM "Person" x WHERE x."documentId" = d."id"),
				(SELECT string_agg(l::text, '' ORDER BY l."childId", l."parentId") FROM "ParentLink" l
					JOIN "Person" x ON x."id" = l."childId" WHERE x."documentId" = d."id"),
				(SELECT string_agg(l::text, '' ORDER BY l."aId", l."bId") FROM "Spouse" l
					JOIN "Person" x ON x."id" = l."aId" WHERE x."documentId" = d."id"),
				(SELECT string_agg(x::text, '' ORDER BY x."id") FROM "RelNode" x WHERE x."documentId" = d."id"),
				(SELECT string_agg(x::text, '' ORDER BY x."id") FROM "RelType" x WHERE x."documentId" = d."id"),
				(SELECT string_agg(l::text, '' ORDER BY l."id") FROM "RelLink" l
					JOIN "RelNode" x ON x."id" = l."fromId" WHERE x."documentId" = d."id"),
				(SELECT string_agg(x::text, '' ORDER BY x."id") FROM "Pin" x WHERE x."documentId" = d."id")
				)) AS v
			FROM "Document" d JOIN "Folder" f ON f."id" = d."folderId"
			WHERE d."userId" = ${userId} AND d."deletedAt" IS NULL AND f."deletedAt" IS NULL
			ORDER BY d."updatedAt" DESC`,
		// Photos visibles (pas celles de la corbeille), les plus récentes d'abord
		prisma.$queryRaw<ImageRow[]>`
			SELECT i."id", i."kind"::text AS kind, length(i."data")::int AS bytes FROM "Image" i
			WHERE i."userId" = ${userId} AND i."id" IN (
				SELECT f."imageId" FROM "Folder" f WHERE f."userId" = ${userId} AND f."deletedAt" IS NULL
				UNION SELECT coalesce(p."imageId", n."imageId", d."imageId") FROM "Document" d
					JOIN "Folder" f ON f."id" = d."folderId"
					LEFT JOIN "Person" p ON p."documentId" = d."id"
					LEFT JOIN "RelNode" n ON n."documentId" = d."id"
					WHERE d."userId" = ${userId} AND d."deletedAt" IS NULL AND f."deletedAt" IS NULL)
			ORDER BY i."createdAt" DESC`,
		Promise.all([
			prisma.folder.count({ where: { userId, deletedAt: { not: null } } }),
			prisma.document.count({ where: { userId, deletedAt: { not: null } } })
		])
	]);

	const base = md5(salt, tags);
	const home = md5(base, user, trash, folders.map((f) => [f.id, f.v]).sort());
	const pages = [
		// L'ordre « Récents » change à chaque dossier ouvert : seule la page principale le suit
		{
			path: '/',
			v: md5(
				home,
				folders.map((f) => f.id)
			)
		},
		{ path: '/?tri=az', v: home },
		{ path: '/profil', v: md5(home, 'profil') },
		{ path: '/corbeille', v: md5(home, 'corbeille') },
		...tags.flatMap((t) => [
			{ path: `/?tags=${t.id}`, v: home },
			{ path: `/?tags=${t.id}&tri=az`, v: home }
		]),
		...folders.flatMap((f) =>
			['', '?tri=az', '?tri=type'].map((q) => ({
				path: `/dossiers/${f.id}${q}`,
				v: md5(base, f.v)
			}))
		),
		...docs.map((d) => ({ path: `/dossiers/${d.folderId}/${d.id}`, v: md5(salt, d.v) }))
	];
	return {
		user: userId,
		docs: docs.length,
		pages,
		images: [
			...(user.avatarUpdatedAt
				? [{ url: `/profil/avatar?v=${user.avatarUpdatedAt.getTime()}`, bytes: 30_000 }]
				: []),
			...images.flatMap((i) => [
				// Liste d'un dossier : la miniature, pas la grande photo (mémoire du téléphone)
				...(i.kind === 'DOCUMENT' ? [{ url: `${imageUrl(i.id)}?mini`, bytes: 25_000 }] : []),
				{ url: imageUrl(i.id), bytes: i.bytes }
			])
		]
	};
}
