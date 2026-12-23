/**
 * Dossiers et tags : constantes et types partagés (navigateur et serveur).
 */

/** Couleurs au choix de l'utilisateur : lisibles en clair comme en sombre (voir --u-* dans app.css). */
export const USER_COLORS = {
	bleu: '#4a6fa5',
	vert: '#4f8a68',
	rose: '#a5506a',
	violet: '#7e68b0',
	canard: '#3f8a8c',
	ardoise: '#66768c',
	prune: '#93608a',
	olive: '#7d8445',
	brique: '#b0533f',
	ocre: '#a8823a',
	ciel: '#4f8fc0',
	menthe: '#4e9e88',
	lavande: '#8f86c9',
	brun: '#86644e',
	gris: '#7b8088',
	sapin: '#3d6b55'
} as const;
export type UserColor = keyof typeof USER_COLORS;
export const COLOR_KEYS = Object.keys(USER_COLORS) as UserColor[];
export const colorHex = (c: string) => USER_COLORS[c as UserColor] ?? USER_COLORS.bleu;

/** Icônes de dossier (sprite : « f-<nom> »). */
export const FOLDER_ICONS = [
	'book',
	'book-open',
	'books',
	'crown',
	'crown-simple',
	'sword',
	'shield',
	'castle',
	'scroll',
	'feather',
	'flag',
	'globe',
	'compass',
	'anchor',
	'bank',
	'church',
	'mountains',
	'airplane',
	'planet',
	'flask',
	'brain',
	'lightbulb',
	'palette',
	'music',
	'film',
	'graduation',
	'heart',
	'star',
	'tree',
	'leaf',
	'flower',
	'house',
	'briefcase',
	'coffee',
	'cooking',
	'gift'
] as const;
export type FolderIcon = (typeof FOLDER_ICONS)[number];

export type TagSummary = { id: string; name: string; color: string; folders: number };

export type FolderSummary = {
	id: string;
	name: string;
	description: string;
	icon: string;
	color: string;
	imageId: string | null;
	imageUrl: string | null;
	tagIds: string[];
	documents: number;
};

/** Tri des dossiers : « Récents » (ouverts récemment) ou alphabétique. */
export const SORTS = { recents: 'Récents', az: 'A → Z' } as const;
export type FolderSort = keyof typeof SORTS;

/** Affichage galerie ou lignes, mémorisé par écran (cookie lu par le serveur : pas de saut à l'ouverture). */
export type ViewMode = 'galerie' | 'lignes';
export const VIEW_COOKIE = {
	accueil: 'mynotes_vue_accueil',
	dossier: 'mynotes_vue_dossier'
} as const;
export const parseView = (v: string | undefined): ViewMode =>
	v === 'lignes' ? 'lignes' : 'galerie';

/** Tags choisis dans l'URL (?tags=a,b) → liste d'identifiants. */
export const parseTagParam = (v: string | null) =>
	(v ?? '')
		.split(',')
		.map((s) => s.trim())
		.filter((s) => /^[a-z0-9]{20,32}$/.test(s))
		.slice(0, 20);
