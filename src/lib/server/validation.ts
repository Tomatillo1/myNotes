import { z } from 'zod';
import { PASSWORD_MAX, isPasswordValid } from '$lib/rules/password';
import { THEMES } from '$lib/theme';
import { COLOR_KEYS, FOLDER_ICONS } from '$lib/folders';

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

const email = z
	.string()
	.trim()
	.toLowerCase()
	.max(254)
	.pipe(z.email({ message: 'Adresse email invalide' }));

const username = z.string().trim().regex(USERNAME_RE, '3 à 20 caractères : lettres, chiffres ou _');

const newPassword = z
	.string()
	.max(PASSWORD_MAX)
	.refine(isPasswordValid, '8 caractères minimum, une majuscule et un chiffre');

export const loginSchema = z.object({
	email,
	password: z.string().min(1, 'Mot de passe requis').max(PASSWORD_MAX)
});

export const registerSchema = z
	.object({
		username,
		email,
		password: newPassword,
		confirm: z.string()
	})
	.refine((d) => d.password === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const forgotSchema = z.object({ email });

export const resetSchema = z
	.object({ password: newPassword, confirm: z.string() })
	.refine((d) => d.password === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const resetTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const profileSchema = z
	.object({
		username,
		email,
		currentPassword: z.string().max(PASSWORD_MAX).optional().default(''),
		newPassword: z
			.union([z.literal(''), newPassword])
			.optional()
			.default(''),
		confirm: z.string().optional().default('')
	})
	.refine((d) => d.newPassword === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const deleteAccountSchema = z.object({
	password: z.string().min(1, 'Mot de passe requis').max(PASSWORD_MAX)
});

/** Transforme FormData en objet (les cases à cocher absentes restent undefined). */
export function formToObject(data: FormData): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [k, v] of data) if (typeof v === 'string') out[k] = v;
	return out;
}

/** Premier message d'erreur par champ. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
	const out: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = String(issue.path[0] ?? 'form');
		out[key] ??= issue.message;
	}
	return out;
}

/** N'autorise qu'une redirection interne (pas d'open redirect). */
export function safeNext(next: string | null): string {
	return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
		? next
		: '/';
}

/** Réglages de l'appli, enregistrés sur le compte. */
export const preferencesSchema = z.object({ theme: z.enum(THEMES) });

// ---------------------------------------------------------------------
// Dossiers et tags
// ---------------------------------------------------------------------
export const cuidSchema = z.string().regex(/^[a-z0-9]{20,32}$/);
const color = z.enum(COLOR_KEYS as [string, ...string[]]);

export const folderSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom au dossier').max(60, '60 caractères maximum'),
	description: z.string().trim().max(600, '600 caractères maximum').default(''),
	icon: z.enum(FOLDER_ICONS),
	color,
	imageId: cuidSchema.nullable().optional(),
	tagIds: z.array(cuidSchema).max(20).default([])
});

export const tagSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Donne un nom au tag')
		.max(30, '30 caractères maximum')
		.transform((s) => s.replace(/\s+/g, ' ')),
	color
});

// ---------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------
const docTitle = z.string().trim().max(120, '120 caractères maximum');

export const newDocSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('TEXTE'),
		title: docTitle.optional(),
		html: z.string().max(300_000).optional()
	}),
	z.object({ type: z.literal('ARBRE'), title: docTitle.optional() }),
	z.object({ type: z.literal('RELATIONS'), title: docTitle.optional() }),
	z.object({ type: z.literal('CARTE'), title: docTitle.optional() }),
	z.object({
		type: z.literal('IMAGE'),
		imageId: cuidSchema,
		title: docTitle.optional(),
		caption: z.string().max(2000, '2 000 caractères maximum').optional()
	})
]);

export const docPatchSchema = z
	.object({
		title: docTitle.optional(),
		content: z.string().max(300_000, 'Texte trop long').optional(),
		caption: z.string().max(2000, '2 000 caractères maximum').optional(),
		imageId: cuidSchema.optional(),
		folderId: cuidSchema.optional()
	})
	.refine((p) => Object.values(p).some((v) => v !== undefined), 'Rien à modifier');

// ---- Arbre généalogique
const short = (n: number) => z.string().trim().max(n, `${n} caractères maximum`);
export const personSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom').max(120, '120 caractères maximum'),
	gender: z.enum(['M', 'F'], { message: 'Choisis Homme ou Femme' }),
	title: short(120).optional(),
	born: short(60).optional(),
	died: short(60).optional(),
	description: short(5000).optional(),
	imageId: cuidSchema.nullable().optional(),
	familyId: cuidSchema.nullable().optional()
});
export const personPatchSchema = personSchema.partial();
const relKind = z.enum(['parent', 'child', 'spouse']);
export const addPersonSchema = z
	.object({
		person: personSchema.optional(),
		existingId: cuidSchema.optional(),
		rel: z
			.object({ kind: relKind, of: cuidSchema, otherParentId: cuidSchema.nullable().optional() })
			.optional()
	})
	.refine((d) => !!d.person !== !!d.existingId, 'Requête invalide')
	.refine((d) => !d.existingId || !!d.rel, 'Requête invalide');
export const linkSchema = z.object({ kind: relKind, of: cuidSchema, other: cuidSchema });
export const familySchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom').max(60, '60 caractères maximum'),
	color
});
export const familyPatchSchema = familySchema.partial();

// ---- Document Relations
const coord = z.number().finite().min(-1e6).max(1e6);
export const relNodeSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom').max(120, '120 caractères maximum'),
	description: short(5000).optional(),
	color: color.optional(),
	imageId: cuidSchema.nullable().optional(),
	x: coord.optional(),
	y: coord.optional()
});
export const relNodePatchSchema = relNodeSchema.partial();
export const addRelNodeSchema = z.object({
	node: relNodeSchema,
	link: z
		.object({
			other: cuidSchema,
			typeId: cuidSchema,
			note: short(300).optional(),
			out: z.boolean().optional()
		})
		.optional()
});
export const relMovesSchema = z.object({
	moves: z
		.array(z.object({ id: cuidSchema, x: coord, y: coord }))
		.min(1)
		.max(500)
});
export const relTypeSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom au type').max(40, '40 caractères maximum'),
	color,
	style: z.enum(['PLEIN', 'TIRETS', 'POINTILLES', 'DOUBLE']),
	arrow: z.enum(['AUCUNE', 'UN_SENS', 'DEUX_SENS'])
});
export const relTypePatchSchema = relTypeSchema.partial();
export const relLinkSchema = z.object({
	from: cuidSchema,
	to: cuidSchema,
	typeId: cuidSchema,
	note: short(300).optional()
});
export const relLinkPatchSchema = z.object({
	typeId: cuidSchema.optional(),
	note: short(300).optional(),
	swap: z.boolean().optional()
});

// ---- Document Carte
export const pinSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom').max(120, '120 caractères maximum'),
	note: short(5000).optional(),
	date: short(60).optional(),
	color,
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180)
});
export const pinPatchSchema = pinSchema.partial();
export const placeQuerySchema = z.string().trim().min(2).max(120);

// ---- Clés API
export const apiKeySchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom à la clé').max(40, '40 caractères maximum')
});
export const appendSchema = z.object({ html: z.string().min(1).max(300_000, 'Texte trop long') });
/** API : remplacer un texte demande la version lue (`updatedAt`), pour ne rien écraser. */
export const apiDocPatchSchema = docPatchSchema.and(
	z.object({ version: z.iso.datetime().optional() })
);
