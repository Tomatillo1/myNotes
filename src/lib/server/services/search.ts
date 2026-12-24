/**
 * Recherche dans toutes les notes d'un compte. Une seule requête sur un « corpus » (dossiers,
 * documents, personnes, bulles, liens, épingles) ; chaque mot doit s'y trouver en début de mot.
 * Rien trouvé : les mots absents des notes sont corrigés (trigrammes pg_trgm, puis distance).
 */
import { Prisma } from '../../../../generated/client';
import type { DocType } from '$lib/documents';
import { DomainError } from '$lib/server/errors';
import { imageUrl } from '$lib/server/images';
import { prisma } from '$lib/server/prisma';
import { memoryStore, rateLimit } from '$lib/server/rate-limit';
import {
	closest,
	excerpt,
	findTerms,
	toTerms,
	type Hit,
	type HitKind,
	type SearchResult
} from '$lib/search';

const PER_GROUP = 30;
const LABELS: [HitKind, string][] = [
	['document', 'Documents'],
	['personne', 'Personnes'],
	['lieu', 'Lieux'],
	['lien', 'Liens'],
	['dossier', 'Dossiers']
];
const store = memoryStore();

type Row = {
	kind: HitKind;
	id: string;
	title: string;
	body: string;
	folderId: string;
	folderName: string;
	docId: string | null;
	docTitle: string | null;
	docType: DocType | null;
	color: string | null;
	imageId: string | null;
};

const DOC = Prisma.sql`d."folderId", f."name", d."id", d."title", d."type"::text`;
const mine = (userId: string) =>
	Prisma.sql`d."userId" = ${userId} AND d."deletedAt" IS NULL AND f."deletedAt" IS NULL`;

/** Tout ce qui se cherche. Arbre, relations, carte : le titre seul, leur contenu a ses lignes. */
const corpus = (userId: string) => Prisma.sql`
	SELECT 'dossier' kind, f."id" id, f."name" title, f."description" body,
		f."id" "folderId", f."name" "folderName", NULL::text "docId", NULL::text "docTitle",
		NULL::text "docType", f."color" color, NULL::text "imageId", f."updatedAt" at
	FROM "Folder" f WHERE f."userId" = ${userId} AND f."deletedAt" IS NULL
	UNION ALL
	SELECT 'document', d."id", d."title",
		CASE d."type" WHEN 'TEXTE' THEN d."plain" WHEN 'IMAGE' THEN d."caption" ELSE '' END,
		${DOC}, NULL, NULL, d."updatedAt"
	FROM "Document" d JOIN "Folder" f ON f."id" = d."folderId" WHERE ${mine(userId)}
	UNION ALL
	SELECT 'personne', p."id", p."name",
		concat_ws(' · ', NULLIF(p."title", ''), NULLIF(concat_ws(' – ', NULLIF(p."born", ''), NULLIF(p."died", '')), ''), NULLIF(p."description", '')),
		${DOC}, fam."color", p."imageId", p."updatedAt"
	FROM "Person" p JOIN "Document" d ON d."id" = p."documentId"
		JOIN "Folder" f ON f."id" = d."folderId" LEFT JOIN "Family" fam ON fam."id" = p."familyId"
	WHERE ${mine(userId)}
	UNION ALL
	SELECT 'personne', n."id", n."name", n."description", ${DOC}, n."color", n."imageId", n."updatedAt"
	FROM "RelNode" n JOIN "Document" d ON d."id" = n."documentId"
		JOIN "Folder" f ON f."id" = d."folderId" WHERE ${mine(userId)}
	UNION ALL
	SELECT 'lien', a."id", a."name" || ' – ' || b."name", l."note", ${DOC}, t."color", NULL, l."createdAt"
	FROM "RelLink" l JOIN "RelNode" a ON a."id" = l."fromId" JOIN "RelNode" b ON b."id" = l."toId"
		JOIN "RelType" t ON t."id" = l."typeId" JOIN "Document" d ON d."id" = a."documentId"
		JOIN "Folder" f ON f."id" = d."folderId" WHERE ${mine(userId)} AND l."note" <> ''
	UNION ALL
	SELECT 'lieu', p."id", p."name", concat_ws(' · ', NULLIF(p."date", ''), NULLIF(p."note", '')),
		${DOC}, p."color", NULL, p."updatedAt"
	FROM "Pin" p JOIN "Document" d ON d."id" = p."documentId"
		JOIN "Folder" f ON f."id" = d."folderId" WHERE ${mine(userId)}`;

const folded = (x: Prisma.Sql) => Prisma.sql`unaccent(lower(normalize(${x}, NFC)))`;
// Les mots ne contiennent que des lettres et des chiffres (toTerms) : rien à échapper
const has = (hay: Prisma.Sql, terms: string[]) =>
	Prisma.join(
		terms.map((t) => Prisma.sql`${hay} ~ ${'\\m' + t}`),
		' AND '
	);

async function find(userId: string, terms: string[]): Promise<Row[]> {
	// Un lien ne sort que si sa note contient un des mots : sinon chaque nom sortirait en double
	return prisma.$queryRaw<Row[]>`
		WITH c AS (${corpus(userId)}),
		h AS (SELECT c.*, ${folded(Prisma.sql`title`)} ft, ${folded(Prisma.sql`body`)} fb FROM c),
		m AS (
			SELECT *, (${has(Prisma.sql`ft`, terms)}) named, ft ~ ${'^' + terms[0]} first
			FROM h WHERE ${has(Prisma.sql`(ft || ' ' || fb)`, terms)}
				AND (kind <> 'lien' OR ${Prisma.join(
					terms.map((t) => Prisma.sql`fb ~ ${'\\m' + t}`),
					' OR '
				)})
		),
		r AS (SELECT *, row_number() OVER (
			PARTITION BY kind ORDER BY named DESC, (named AND first) DESC, at DESC, id
		) n FROM m)
		SELECT kind, id, title, body, "folderId", "folderName", "docId", "docTitle", "docType", color, "imageId"
		FROM r WHERE n <= ${PER_GROUP + 1} ORDER BY kind, n`;
}

/** Mots corrigés, ou null si rien ne ressemble. */
async function correct(userId: string, terms: string[]): Promise<string[] | null> {
	const out: string[] = [];
	for (const t of terms) {
		const rows = await prisma.$queryRaw<{ w: string }[]>`
			WITH c AS (${corpus(userId)}),
			w AS (SELECT DISTINCT regexp_split_to_table(${folded(Prisma.sql`title || ' ' || body`)}, '[^[:alnum:]]+') w FROM c)
			SELECT w FROM w WHERE w LIKE ${t + '%'} OR (length(w) > 2 AND similarity(w, ${t}) > 0.2)
			ORDER BY (w LIKE ${t + '%'}) DESC, similarity(w, ${t}) DESC, w LIMIT 40`;
		const words = rows.map((r) => r.w);
		if (words[0]?.startsWith(t)) out.push(t);
		else {
			const c = closest(t, words);
			if (!c) return null;
			out.push(c);
		}
	}
	return out.join(' ') === terms.join(' ') ? null : out;
}

const DOC_LABEL: Partial<Record<DocType, string>> = {
	ARBRE: 'Arbre',
	RELATIONS: 'Relations',
	CARTE: 'Carte'
};

function toHit(r: Row, terms: string[]): Hit {
	const page = r.docId ? `/dossiers/${r.folderId}/${r.docId}` : `/dossiers/${r.folderId}`;
	const inBody = findTerms(r.body, terms).length > 0;
	const param =
		r.kind === 'document'
			? r.docType === 'TEXTE' && inBody
				? `?mot=${encodeURIComponent(terms.join(' '))}`
				: ''
			: r.kind === 'dossier'
				? ''
				: `?voir=${r.id}`;
	return {
		kind: r.kind,
		id: `${r.kind}-${r.id}-${r.body.length}`,
		title: r.title,
		text: excerpt(r.body, terms, r.kind === 'document' ? 130 : 80),
		where:
			r.kind === 'dossier'
				? ''
				: r.kind === 'document'
					? r.folderName
					: `${DOC_LABEL[r.docType!]} « ${r.docTitle} »`,
		href: page + param,
		docType: r.docType,
		color: r.color,
		photo: r.imageId ? imageUrl(r.imageId) : null
	};
}

/** Mot corrigé tel qu'il est écrit dans les notes (« Marguerite », pas « marguerite »). */
function written(terms: string[], rows: Row[]): string {
	return terms
		.map((t) => {
			for (const r of rows)
				for (const text of [r.title, r.body]) {
					const at = findTerms(text, [t])[0];
					if (at) return text.slice(at[0]).match(/^[\p{L}\p{N}\p{M}]+/u)?.[0] ?? t;
				}
			return t;
		})
		.join(' ');
}

export async function searchAll(userId: string, q: string): Promise<SearchResult> {
	let terms = toTerms(q);
	if (terms.join('').length < 2) return { terms: [], corrected: null, groups: [] };
	if (!(await rateLimit(`recherche:${userId}`, 120, 60_000, store)))
		throw new DomainError(429, 'Trop de recherches, attends une minute');
	let rows = await find(userId, terms);
	let corrected: string | null = null;
	if (!rows.length) {
		const fixed = await correct(userId, terms);
		if (fixed) {
			rows = await find(userId, fixed);
			if (rows.length) {
				terms = fixed;
				corrected = written(fixed, rows);
			}
		}
	}
	return {
		terms,
		corrected,
		groups: LABELS.map(([kind, label]) => {
			const list = rows.filter((r) => r.kind === kind);
			return {
				kind,
				label,
				hits: list.slice(0, PER_GROUP).map((r) => toHit(r, terms)),
				more: list.length > PER_GROUP
			};
		}).filter((g) => g.hits.length)
	};
}
