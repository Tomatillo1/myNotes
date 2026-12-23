/**
 * Documents : types, couleurs et petits utilitaires partagés (navigateur et serveur).
 */
export const DOC_TYPES = {
	TEXTE: {
		label: 'Texte',
		icon: 'doc-texte',
		color: '#4a6fa5',
		hint: 'Notes, dates, synthèses, citations'
	},
	IMAGE: {
		label: 'Image',
		icon: 'doc-image',
		color: '#4f8a68',
		hint: 'Photo, tableau, carte scannée'
	},
	ARBRE: {
		label: 'Arbre généalogique',
		icon: 'doc-arbre',
		color: '#3f8a8c',
		hint: 'Une famille, dessinée toute seule',
		step: 3
	},
	RELATIONS: {
		label: 'Relations',
		icon: 'doc-relations',
		color: '#7e68b0',
		hint: 'Alliés, ennemis, amours…',
		step: 4
	},
	CARTE: {
		label: 'Carte',
		icon: 'doc-carte',
		color: '#7d8445',
		hint: 'Des lieux épinglés sur une carte',
		step: 5
	}
} as const;
export type DocType = keyof typeof DOC_TYPES;
export const DOC_ORDER: DocType[] = ['TEXTE', 'IMAGE', 'ARBRE', 'RELATIONS', 'CARTE'];

export type DocSummary = {
	id: string;
	type: DocType;
	title: string;
	/** Début du texte (Texte) ou de la légende (Image) */
	excerpt: string;
	/** Image : miniature (≈ 360 px) pour la liste du dossier */
	thumb: string | null;
	updatedAt: string;
};

export type DocDetail = DocSummary & {
	folderId: string;
	content: string;
	caption: string;
	imageUrl: string | null;
};

/** Tri des documents d'un dossier. */
export const DOC_SORTS = { recents: 'Récents', az: 'A → Z', type: 'Par type' } as const;
export type DocSort = keyof typeof DOC_SORTS;

/** Surligneur : teintes transparentes, lisibles sous un texte clair comme foncé. */
export const HIGHLIGHTS = [
	{ name: 'Jaune', value: 'rgba(250, 204, 21, 0.38)' },
	{ name: 'Vert', value: 'rgba(74, 222, 128, 0.32)' },
	{ name: 'Bleu', value: 'rgba(96, 165, 250, 0.32)' },
	{ name: 'Rose', value: 'rgba(244, 114, 182, 0.32)' },
	{ name: 'Orange', value: 'rgba(251, 146, 60, 0.34)' }
] as const;

/** Couleurs du texte (la couleur « normale » suit le thème clair / sombre). */
export const TEXT_COLORS = [
	{ name: 'Rouge', value: '#c2453a' },
	{ name: 'Bleu', value: '#3f73b8' },
	{ name: 'Vert', value: '#3f8a5c' },
	{ name: 'Violet', value: '#8063c0' },
	{ name: 'Ocre', value: '#b07d22' },
	{ name: 'Gris', value: '#7b8088' }
] as const;

/** Tailles de texte : petit / normal / grand. */
export const FONT_SIZES = { petit: '0.875em', grand: '1.3em' } as const;

/** « à l'instant », « il y a 5 min », « il y a 2 h », « hier », « il y a 3 j », « 12 déc. » */
export function ago(iso: string, now = Date.now()): string {
	const d = new Date(iso);
	const s = Math.max(0, (now - d.getTime()) / 1000);
	if (s < 60) return 'à l’instant';
	if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
	if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
	const days = Math.floor(s / 86400);
	if (days === 1) return 'hier';
	if (days < 7) return `il y a ${days} j`;
	return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
