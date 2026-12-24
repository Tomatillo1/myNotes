/**
 * Recherche dans tout le contenu : petites fonctions partagées (serveur : filtre et correction ;
 * navigateur : surlignage). Accents, majuscules et ponctuation ne comptent pas ; un mot tapé
 * trouve les mots qui COMMENCENT par lui (« marg » → « Marguerite », pas « amarrage »).
 */
import type { DocType } from '$lib/documents';

export type HitKind = 'dossier' | 'document' | 'personne' | 'lieu' | 'lien';
export type Hit = {
	kind: HitKind;
	id: string;
	title: string;
	/** Extrait autour du mot trouvé */
	text: string;
	/** « Arbre « Capétiens » », « Les Rois maudits » */
	where: string;
	/** Adresse qui ouvre au bon endroit */
	href: string;
	docType: DocType | null;
	color: string | null;
	photo: string | null;
};
export type SearchResult = {
	/** Mots réellement cherchés (corrigés si besoin), à surligner */
	terms: string[];
	/** Orthographe corrigée : ce qui a été cherché à la place, sinon null */
	corrected: string | null;
	groups: { kind: HitKind; label: string; hits: Hit[]; more: boolean }[];
};

const LIGATURES: Record<string, string> = { œ: 'oe', æ: 'ae', ß: 'ss', ø: 'o', ł: 'l' };

/** Texte simplifié + position d'origine de chaque caractère (pour surligner le vrai texte). */
function foldMap(text: string): { s: string; at: number[] } {
	let s = '';
	const at: number[] = [];
	let i = 0;
	for (const ch of text) {
		const low = ch.toLowerCase();
		const out = LIGATURES[low] ?? low.normalize('NFD').replace(/\p{M}/gu, '');
		for (let k = 0; k < out.length; k++) at.push(i);
		s += out;
		i += ch.length;
	}
	at.push(i);
	return { s, at };
}
export const fold = (text: string) => foldMap(text).s;

/** Mots de la recherche ; les lettres seules (« d' ») sont ignorées s'il y a autre chose. */
export function toTerms(q: string): string[] {
	const all = [
		...new Set(
			fold(q)
				.split(/[^\p{L}\p{N}]+/u)
				.filter(Boolean)
		)
	];
	const long = all.filter((t) => t.length > 1);
	return (long.length ? long : all).slice(0, 8);
}

/** Endroits du texte où un des mots commence : [début, fin] dans le texte d'origine. */
export function findTerms(text: string, terms: string[]): [number, number][] {
	if (!terms.length) return [];
	const { s, at } = foldMap(text);
	const alt = [...terms].sort((a, b) => b.length - a.length).join('|');
	const out: [number, number][] = [];
	for (const m of s.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt})`, 'gu')))
		out.push([at[m.index], at[m.index + m[0].length]]);
	return out;
}

/** Texte découpé pour l'affichage : morceaux surlignés ou non. */
export function segments(text: string, terms: string[]): { t: string; on: boolean }[] {
	const out: { t: string; on: boolean }[] = [];
	let i = 0;
	for (const [a, b] of findTerms(text, terms)) {
		if (a > i) out.push({ t: text.slice(i, a), on: false });
		out.push({ t: text.slice(a, b), on: true });
		i = b;
	}
	if (i < text.length) out.push({ t: text.slice(i), on: false });
	return out;
}

/** Extrait d'un texte long, qui commence juste avant le premier mot trouvé. */
export function excerpt(text: string, terms: string[], size = 130): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	const first = findTerms(flat, terms)[0]?.[0] ?? 0;
	let start = first > 40 ? flat.lastIndexOf(' ', first - 20) + 1 : 0;
	if (start > first) start = first;
	let end = Math.min(flat.length, start + size);
	if (end < flat.length) end = Math.max(flat.lastIndexOf(' ', end), first + 1);
	return `${start ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}

/** Nombre de fautes entre deux mots (lettre en trop, en moins, changée, ou deux inversées). */
export function typos(a: string, b: string): number {
	const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) d[0][j] = j;
	for (let i = 1; i <= a.length; i++)
		for (let j = 1; j <= b.length; j++) {
			d[i][j] = Math.min(
				d[i - 1][j] + 1,
				d[i][j - 1] + 1,
				d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
			);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
				d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
		}
	return d[a.length][b.length];
}

/** Mot le plus proche dans les notes, si l'écart ressemble à une faute de frappe. */
export function closest(term: string, words: string[]): string | null {
	const max = term.length < 4 ? 0 : term.length < 6 ? 1 : 2;
	let best: { w: string; n: number } | null = null;
	for (const w of words) {
		// Mot pas fini de taper : comparé aussi au début du mot
		const n = Math.min(typos(term, w), typos(term, w.slice(0, term.length)) + 0.5);
		if (n <= max + 0.5 && (!best || n < best.n)) best = { w, n };
	}
	return best?.w ?? null;
}
