/**
 * Document Relations : bulles (personnes, groupes, institutions) reliées par des liens dont
 * l'utilisateur crée les types (couleur + trait + sens). Partagé navigateur / serveur.
 */
import { colorHex } from '$lib/folders';

export type LinkStyle = 'PLEIN' | 'TIRETS' | 'POINTILLES' | 'DOUBLE';
export type LinkArrow = 'AUCUNE' | 'UN_SENS' | 'DEUX_SENS';

export type RelNodeT = {
	id: string;
	name: string;
	description: string;
	color: string;
	photo: string | null;
	x: number;
	y: number;
};
export type RelTypeT = {
	id: string;
	name: string;
	color: string;
	style: LinkStyle;
	arrow: LinkArrow;
};
export type RelLinkT = { id: string; from: string; to: string; typeId: string; note: string };
export type Graph = { nodes: RelNodeT[]; types: RelTypeT[]; links: RelLinkT[] };

export const MAX_NODES = 500;
export const MAX_TYPES = 40;
export const MAX_LINKS = 2000;

export const STYLES: { key: LinkStyle; label: string }[] = [
	{ key: 'PLEIN', label: 'Plein' },
	{ key: 'TIRETS', label: 'Tirets' },
	{ key: 'POINTILLES', label: 'Pointillés' },
	{ key: 'DOUBLE', label: 'Double' }
];
export const ARROWS: { key: LinkArrow; label: string }[] = [
	{ key: 'AUCUNE', label: 'Sans flèche' },
	{ key: 'UN_SENS', label: 'Un sens' },
	{ key: 'DEUX_SENS', label: 'Deux sens' }
];

/** Pointillés SVG du trait (le double est dessiné en deux traits parallèles). */
export const DASH: Record<LinkStyle, string | undefined> = {
	PLEIN: undefined,
	TIRETS: '9 6',
	POINTILLES: '1.5 5',
	DOUBLE: undefined
};

/** Initiales d'une bulle comme sur la maquette : « Ma » (Marigny), « PI » (Philippe IV). */
export function bubbleInitials(name: string): string {
	const words = name
		.trim()
		.split(/[\s'’-]+/)
		.filter((w) => w && !/^(d|de|du|des|la|le|les|l|of|von|van)$/i.test(w));
	if (!words.length) return '?';
	if (words.length === 1) {
		const ch = [...words[0]];
		return (ch[0].toUpperCase() + (ch[1] ?? '')).trim();
	}
	return (([...words[0]][0] ?? '') + ([...words[1]][0] ?? '')).toUpperCase();
}

export const nodeColor = (n: { color: string }) => colorHex(n.color);

/** Liens d'une bulle, pour sa fiche : type, autre bulle, sens vu depuis la bulle. */
export function linksOf(g: Graph, id: string) {
	const byId = new Map(g.nodes.map((n) => [n.id, n]));
	const types = new Map(g.types.map((t) => [t.id, t]));
	return g.links
		.filter((l) => l.from === id || l.to === id)
		.map((l) => {
			const other = byId.get(l.from === id ? l.to : l.from)!;
			const type = types.get(l.typeId)!;
			const dir: 'out' | 'in' | 'both' | 'none' =
				type.arrow === 'AUCUNE'
					? 'none'
					: type.arrow === 'DEUX_SENS'
						? 'both'
						: l.from === id
							? 'out'
							: 'in';
			return { link: l, other, type, dir };
		})
		.filter((x) => x.other && x.type)
		.sort(
			(a, b) =>
				a.type.name.localeCompare(b.type.name, 'fr') ||
				a.other.name.localeCompare(b.other.name, 'fr')
		);
}

/** Problème qui empêche un lien (affiché à la place du bouton), ou null. */
export function linkIssue(g: Graph, from: string, to: string, typeId: string, exceptId?: string) {
	if (from === to) return 'Une bulle ne peut pas être liée à elle-même';
	const t = g.types.find((x) => x.id === typeId);
	if (!t) return 'Choisis un type de lien';
	const dup = g.links.some(
		(l) =>
			l.id !== exceptId &&
			l.typeId === typeId &&
			((l.from === from && l.to === to) ||
				(t.arrow !== 'UN_SENS' && l.from === to && l.to === from))
	);
	return dup ? 'Ce lien existe déjà' : null;
}

/**
 * Place une nouvelle bulle : près de `near` (sur un cercle autour, à l'endroit le plus libre),
 * sinon à droite du dessin.
 */
export function placeNew(g: Graph, near?: string | null): { x: number; y: number } {
	const nodes = g.nodes;
	if (!nodes.length) return { x: 0, y: 0 };
	const c = nodes.find((n) => n.id === near);
	const R = 170;
	const free = (x: number, y: number) =>
		Math.min(...nodes.map((n) => Math.hypot(n.x - x, n.y - y)));
	if (c) {
		let best = { x: c.x + R, y: c.y, d: -1 };
		for (const ring of [R, R * 1.6, R * 2.2]) {
			for (let k = 0; k < 16; k++) {
				const a = (k / 16) * Math.PI * 2;
				const x = c.x + Math.cos(a) * ring;
				const y = c.y + Math.sin(a) * ring;
				const d = free(x, y);
				if (d > best.d) best = { x, y, d };
			}
			if (best.d > 120) break;
		}
		return { x: Math.round(best.x), y: Math.round(best.y) };
	}
	const maxX = Math.max(...nodes.map((n) => n.x));
	const midY = nodes.reduce((s, n) => s + n.y, 0) / nodes.length;
	return { x: Math.round(maxX + R), y: Math.round(midY) };
}
