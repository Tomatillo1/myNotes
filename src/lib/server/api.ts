/**
 * API v1 (/api/v1/…), ouverte par une clé API. Même services et mêmes contrôles que l'appli.
 * Ce qui n'est pas dans la table n'existe pas : ni email, ni mot de passe, ni compte, ni clés,
 * ni corbeille à vider. Dossiers et documents supprimés vont à la corbeille ; une personne, une
 * relation, une bulle ou une épingle s'efface pour de bon, comme dans l'appli.
 */
import type { z } from 'zod';
import { DomainError } from '$lib/server/errors';
import { readImage, saveImage, type ImageKind } from '$lib/server/images';
import { searchPlaces } from '$lib/server/places';
import * as docs from '$lib/server/services/documents';
import * as folders from '$lib/server/services/folders';
import * as map from '$lib/server/services/map';
import * as rel from '$lib/server/services/relations';
import { searchAll } from '$lib/server/services/search';
import * as trash from '$lib/server/services/trash';
import * as tree from '$lib/server/services/tree';
import * as v from '$lib/server/validation';

type Ctx = {
	user: { id: string; username: string };
	/** Identifiants de l'adresse, déjà vérifiés */
	id: string;
	sub: string;
	url: URL;
	request: Request;
};
type Handler = (c: Ctx) => Promise<unknown>;

async function read<T extends z.ZodType>(c: Ctx, schema: T): Promise<z.infer<T>> {
	const r = schema.safeParse(await c.request.json().catch(() => null));
	if (r.success) return r.data;
	const i = r.error.issues[0];
	throw new DomainError(400, `${i?.path.join('.') || 'corps'} : ${i?.message ?? 'invalide'}`);
}

async function folder(c: Ctx) {
	const f = (await folders.listFolders(c.user.id)).find((x) => x.id === c.id);
	if (!f) throw new DomainError(404, 'Dossier introuvable');
	return f;
}

async function newDoc(c: Ctx) {
	const d = await read(c, v.newDocSchema);
	const u = c.user.id;
	if (d.type === 'TEXTE') return docs.createText(u, c.id, { title: d.title, html: d.html });
	if (d.type === 'IMAGE') return docs.createImage(u, c.id, d.imageId, d.title, d.caption);
	return docs.createTree(u, c.id, d.title, d.type);
}

async function document(c: Ctx) {
	const d = await docs.getDocument(c.user.id, c.id);
	if (!d) throw new DomainError(404, 'Document introuvable');
	return {
		...d,
		...(d.type === 'ARBRE' ? { tree: await tree.getTree(d.id) } : {}),
		...(d.type === 'RELATIONS' ? { graph: await rel.getGraph(d.id) } : {}),
		...(d.type === 'CARTE' ? { pins: await map.getPins(d.id) } : {})
	};
}

async function patchDoc(c: Ctx) {
	const { version, ...p } = await read(c, v.apiDocPatchSchema);
	if (p.content !== undefined && !version)
		throw new DomainError(400, 'version : obligatoire pour remplacer un texte (updatedAt lu)');
	return docs.updateDocument(c.user.id, c.id, p, version);
}

/** Seulement les champs envoyés : le reste du dossier est gardé. */
async function patchFolder(c: Ctx) {
	const f = await folder(c);
	const sent = await c.request.json().catch(() => null);
	const r = v.folderSchema.safeParse({
		name: f.name,
		description: f.description,
		icon: f.icon,
		color: f.color,
		tagIds: f.tagIds,
		...(sent && typeof sent === 'object' ? sent : {})
	});
	if (!r.success) throw new DomainError(400, r.error.issues[0]?.message ?? 'Requête invalide');
	return folders.updateFolder(c.user.id, c.id, r.data);
}

/** Photo : fichier brut dans le corps, ?type=DOCUMENT|FOLDER|PERSON. */
async function image(c: Ctx) {
	const kind = c.url.searchParams.get('type') ?? 'DOCUMENT';
	if (!['DOCUMENT', 'FOLDER', 'PERSON'].includes(kind))
		throw new DomainError(400, 'type : DOCUMENT, FOLDER ou PERSON');
	const file = new File([await c.request.arrayBuffer()], 'image');
	return saveImage(c.user.id, file, kind as ImageKind);
}

/** « :id » et « :sub » : identifiants. */
export const ROUTES: Record<string, Handler> = {
	'GET moi': async (c) => ({ username: c.user.username }),
	'GET recherche': (c) => searchAll(c.user.id, (c.url.searchParams.get('q') ?? '').slice(0, 120)),
	'GET lieux': async (c) => {
		const q = v.placeQuerySchema.safeParse(c.url.searchParams.get('q') ?? '');
		return q.success ? searchPlaces(c.user.id, q.data) : [];
	},
	'GET corbeille': (c) => trash.listTrash(c.user.id),

	'GET tags': (c) => folders.listTags(c.user.id),
	'POST tags': async (c) => folders.createTag(c.user.id, await read(c, v.tagSchema)),
	'PATCH tags/:id': async (c) => folders.updateTag(c.user.id, c.id, await read(c, v.tagSchema)),

	'GET dossiers': (c) => folders.listFolders(c.user.id),
	'POST dossiers': async (c) => folders.createFolder(c.user.id, await read(c, v.folderSchema)),
	'GET dossiers/:id': async (c) => ({
		...(await folder(c)),
		list: await docs.listDocuments(c.user.id, c.id)
	}),
	'PATCH dossiers/:id': patchFolder,
	'DELETE dossiers/:id': (c) => folders.deleteFolder(c.user.id, c.id),
	'POST dossiers/:id/restaurer': (c) => trash.restoreFolder(c.user.id, c.id),
	'POST dossiers/:id/documents': newDoc,

	'GET documents/:id': document,
	'PATCH documents/:id': patchDoc,
	'DELETE documents/:id': (c) => docs.deleteDocument(c.user.id, c.id),
	'POST documents/:id/restaurer': (c) => trash.restoreDocument(c.user.id, c.id),
	'POST documents/:id/ajouter': async (c) =>
		docs.appendText(c.user.id, c.id, (await read(c, v.appendSchema)).html),

	'POST documents/:id/arbre/personnes': async (c) =>
		tree.addPerson(c.user.id, c.id, await read(c, v.addPersonSchema)),
	'PATCH documents/:id/arbre/personnes/:sub': async (c) =>
		tree.updatePerson(c.user.id, c.id, c.sub, await read(c, v.personPatchSchema)),
	'POST documents/:id/arbre/liens': async (c) => {
		const d = await read(c, v.linkSchema);
		return tree.addLink(c.user.id, c.id, d.kind, d.of, d.other);
	},
	'DELETE documents/:id/arbre/liens': async (c) => {
		const d = await read(c, v.linkSchema);
		return tree.removeLink(c.user.id, c.id, d.kind, d.of, d.other);
	},
	'DELETE documents/:id/arbre/personnes/:sub': (c) => tree.deletePerson(c.user.id, c.id, c.sub),
	'DELETE documents/:id/arbre/familles/:sub': (c) => tree.deleteFamily(c.user.id, c.id, c.sub),
	'POST documents/:id/arbre/familles': async (c) =>
		tree.createFamily(c.user.id, c.id, await read(c, v.familySchema)),
	'PATCH documents/:id/arbre/familles/:sub': async (c) =>
		tree.updateFamily(c.user.id, c.id, c.sub, await read(c, v.familyPatchSchema)),

	'POST documents/:id/relations/bulles': async (c) =>
		rel.addNode(c.user.id, c.id, await read(c, v.addRelNodeSchema)),
	'PATCH documents/:id/relations/bulles/:sub': async (c) =>
		rel.updateNode(c.user.id, c.id, c.sub, await read(c, v.relNodePatchSchema)),
	'POST documents/:id/relations/types': async (c) =>
		rel.addType(c.user.id, c.id, await read(c, v.relTypeSchema)),
	'PATCH documents/:id/relations/types/:sub': async (c) =>
		rel.updateType(c.user.id, c.id, c.sub, await read(c, v.relTypePatchSchema)),
	'POST documents/:id/relations/liens': async (c) =>
		rel.addLink(c.user.id, c.id, await read(c, v.relLinkSchema)),
	'PATCH documents/:id/relations/liens/:sub': async (c) =>
		rel.updateLink(c.user.id, c.id, c.sub, await read(c, v.relLinkPatchSchema)),
	'DELETE documents/:id/relations/bulles/:sub': (c) => rel.deleteNode(c.user.id, c.id, c.sub),
	'DELETE documents/:id/relations/types/:sub': (c) => rel.deleteType(c.user.id, c.id, c.sub),
	'DELETE documents/:id/relations/liens/:sub': (c) => rel.deleteLink(c.user.id, c.id, c.sub),
	'PUT documents/:id/relations/positions': async (c) =>
		rel.movNodes(c.user.id, c.id, (await read(c, v.relMovesSchema)).moves),

	'POST documents/:id/carte/epingles': async (c) =>
		map.addPin(c.user.id, c.id, await read(c, v.pinSchema)),
	'PATCH documents/:id/carte/epingles/:sub': async (c) =>
		map.updatePin(c.user.id, c.id, c.sub, await read(c, v.pinPatchSchema)),

	'DELETE documents/:id/carte/epingles/:sub': (c) => map.deletePin(c.user.id, c.id, c.sub),

	'POST images': image,
	'GET images/:id': async (c) => {
		const im = await readImage(c.user.id, c.id);
		if (!im) throw new DomainError(404, 'Photo introuvable');
		return new Response(new Uint8Array(im.data), { headers: { 'Content-Type': im.mime } });
	}
};

const TABLE = Object.entries(ROUTES).map(([key, handler]) => {
	const [method, path] = key.split(' ');
	return { method, parts: path.split('/'), handler };
});

/** Route demandée et ses identifiants ; null si elle n'existe pas. */
export function match(method: string, path: string) {
	const got = path.split('/');
	for (const r of TABLE) {
		if (r.method !== method || r.parts.length !== got.length) continue;
		const ids: Record<string, string> = {};
		const ok = r.parts.every((p, i) => {
			if (!p.startsWith(':')) return p === got[i];
			ids[p.slice(1)] = got[i];
			return v.cuidSchema.safeParse(got[i]).success;
		});
		if (ok) return { handler: r.handler, id: ids.id ?? '', sub: ids.sub ?? '' };
	}
	return null;
}
