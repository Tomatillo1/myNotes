/**
 * Arbre généalogique : types partagés serveur / navigateur, proches calculés (fiche), données
 * pour family-chart, ancêtre le plus ancien (« Voir tout »).
 */

export type Gender = 'M' | 'F';

export type TreePerson = {
	id: string;
	name: string;
	gender: Gender;
	title: string;
	born: string;
	died: string;
	description: string;
	photo: string | null;
	familyId: string | null;
	parents: string[];
	/** Dans l'ordre des mariages */
	spouses: string[];
	children: string[];
};

export type TreeFamily = { id: string; name: string; color: string };

export type Tree = { people: TreePerson[]; families: TreeFamily[] };

/** Ajout d'un proche à partir d'une personne de l'arbre. */
export type RelKind = 'parent' | 'child' | 'spouse';

export const MAX_PEOPLE = 1000;
export const MAX_FAMILIES = 40;

/** « 1289 – 1316 », « né vers 1290 », « † 1328 », ou vide. */
export function lifespan(p: Pick<TreePerson, 'born' | 'died' | 'gender'>): string {
	const b = p.born.trim();
	const d = p.died.trim();
	if (b && d) return `${b} – ${d}`;
	if (b) return `${p.gender === 'F' ? 'née' : 'né'} ${b}`;
	if (d) return `† ${d}`;
	return '';
}

/** Initiales pour le rond des cartes : « Louis X le Hutin » → « LX ». */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const big = words.filter((w) => /^[\p{Lu}\d]/u.test(w));
	const pick = (big.length ? big : words).slice(0, 2);
	return (
		pick
			.map((w) => [...w][0])
			.join('')
			.toUpperCase() || '?'
	);
}

const index = (t: Tree) => new Map(t.people.map((p) => [p.id, p]));

/** Libellés : [un homme, une femme, des hommes, des femmes, mélangé]. */
const G = {
	parents: ['Père', 'Mère', 'Pères', 'Mères', 'Parents'],
	spouses: ['Époux', 'Épouse', 'Époux', 'Épouses', 'Époux'],
	children: ['Fils', 'Fille', 'Fils', 'Filles', 'Enfants'],
	siblings: ['Frère', 'Sœur', 'Frères', 'Sœurs', 'Frères et sœurs'],
	half: ['Demi-frère', 'Demi-sœur', 'Demi-frères', 'Demi-sœurs', 'Demi-frères et sœurs'],
	grandparents: ['Grand-père', 'Grand-mère', 'Grands-pères', 'Grands-mères', 'Grands-parents'],
	grandchildren: ['Petit-fils', 'Petite-fille', 'Petits-fils', 'Petites-filles', 'Petits-enfants'],
	uncles: ['Oncle', 'Tante', 'Oncles', 'Tantes', 'Oncles et tantes'],
	nephews: ['Neveu', 'Nièce', 'Neveux', 'Nièces', 'Neveux et nièces'],
	cousins: ['Cousin', 'Cousine', 'Cousins', 'Cousines', 'Cousins germains']
} as const;
export type RelGroup = keyof typeof G;

export type Relatives = { key: RelGroup; label: string; people: TreePerson[] }[];

function groupLabel(key: RelGroup, people: TreePerson[]): string {
	const [m, f, mp, fp, mixed] = G[key];
	const one = people.length === 1;
	if (people.every((p) => p.gender === 'M')) return one ? m : mp;
	if (people.every((p) => p.gender === 'F')) return one ? f : fp;
	return mixed;
}

/**
 * Proches calculés à partir des parents / enfants / époux, dans l'ordre de la fiche. Les groupes
 * vides sont omis (la fiche dit lesquels manquent).
 */
export function relatives(t: Tree, id: string): Relatives {
	const by = index(t);
	const get = (ids: Iterable<string>) =>
		[...new Set(ids)].map((i) => by.get(i)).filter((p): p is TreePerson => !!p && p.id !== id);
	const me = by.get(id);
	if (!me) return [];
	const parents = get(me.parents);
	const children = get(me.children);
	const spouses = get(me.spouses);
	const sib = (p: TreePerson) =>
		get(parents.flatMap((x) => x.children)).filter((s) => s.id !== p.id);
	const all = sib(me);
	const full = all.filter(
		(s) => me.parents.length > 0 && me.parents.every((x) => s.parents.includes(x))
	);
	const half = all.filter((s) => !full.includes(s));
	const grandparents = get(parents.flatMap((x) => x.parents));
	const grandchildren = get(children.flatMap((x) => x.children));
	const uncleIds = new Set<string>();
	for (const par of parents) {
		const gp = par.parents.map((x) => by.get(x)).filter((x): x is TreePerson => !!x);
		for (const g of gp) for (const c of g.children) if (c !== par.id) uncleIds.add(c);
	}
	const uncles = get(uncleIds).filter((u) => !me.parents.includes(u.id));
	const nephews = get([...full, ...half].flatMap((s) => s.children));
	const cousins = get(uncles.flatMap((u) => u.children)).filter(
		(c) => !all.some((s) => s.id === c.id)
	);
	const groups: [RelGroup, TreePerson[]][] = [
		['parents', parents],
		['spouses', spouses],
		['children', children],
		['siblings', full],
		['half', half],
		['grandparents', grandparents],
		['grandchildren', grandchildren],
		['uncles', uncles],
		['nephews', nephews],
		['cousins', cousins]
	];
	return groups
		.filter(([, ps]) => ps.length)
		.map(([key, people]) => ({ key, label: groupLabel(key, people), people }));
}

/** Pour la note de la fiche : « Sans frères ni cousins dans cet arbre ». */
export function missingNote(r: Relatives): string | null {
	const has = (k: RelGroup) => r.some((g) => g.key === k);
	const miss: string[] = [];
	if (!has('siblings') && !has('half')) miss.push('frères et sœurs');
	if (!has('cousins')) miss.push('cousins');
	if (!miss.length) return null;
	return `Sans ${miss.join(' ni ')} dans cet arbre`;
}

/** Descendants (sans la personne). */
export function descendants(t: Tree, id: string): Set<string> {
	const by = index(t);
	const out = new Set<string>();
	const stack = [...(by.get(id)?.children ?? [])];
	while (stack.length) {
		const c = stack.pop()!;
		if (out.has(c) || c === id) continue;
		out.add(c);
		stack.push(...(by.get(c)?.children ?? []));
	}
	return out;
}

/** Ancêtres (sans la personne). */
export function ancestors(t: Tree, id: string): Set<string> {
	const by = index(t);
	const out = new Set<string>();
	const stack = [...(by.get(id)?.parents ?? [])];
	while (stack.length) {
		const c = stack.pop()!;
		if (out.has(c) || c === id) continue;
		out.add(c);
		stack.push(...(by.get(c)?.parents ?? []));
	}
	return out;
}

/** Personnes reliées à `id` (parents, enfants, époux, de proche en proche). */
function component(t: Tree, id: string): Set<string> {
	const by = index(t);
	const seen = new Set<string>([id]);
	const stack = [id];
	while (stack.length) {
		const p = by.get(stack.pop()!);
		if (!p) continue;
		for (const n of [...p.parents, ...p.children, ...p.spouses])
			if (!seen.has(n)) {
				seen.add(n);
				stack.push(n);
			}
	}
	return seen;
}

/**
 * « Voir tout » : la personne sans parents qui a le plus de descendants, dans la partie de
 * l'arbre reliée à `from` (à égalité : la première ajoutée).
 */
export function rootAncestor(t: Tree, from: string): string {
	const comp = component(t, from);
	let best = from;
	let score = -1;
	for (const p of t.people) {
		if (!comp.has(p.id) || p.parents.length) continue;
		const n = descendants(t, p.id).size;
		if (n > score) {
			best = p.id;
			score = n;
		}
	}
	return best;
}

/** Données au format family-chart (relations dans les deux sens, sexe obligatoire). */
export function toChartData(t: Tree) {
	return t.people.map((p) => ({
		id: p.id,
		data: { gender: p.gender },
		rels: { parents: [...p.parents], spouses: [...p.spouses], children: [...p.children] }
	}));
}

/**
 * Peut-on relier `a` à `b` ? Renvoie la raison sinon (affichée telle quelle, et vérifiée aussi
 * côté serveur).
 */
export function linkProblem(t: Tree, kind: RelKind, of: string, other: string): string | null {
	const by = index(t);
	const me = by.get(of);
	const o = by.get(other);
	if (!me || !o) return 'Personne introuvable';
	if (of === other) return 'Une personne ne peut pas être reliée à elle-même';
	if (kind === 'parent') {
		if (me.parents.includes(other)) return 'C’est déjà un parent';
		if (me.parents.length >= 2) return 'Cette personne a déjà deux parents';
		if (descendants(t, of).has(other)) return 'Impossible : c’est un descendant';
	}
	if (kind === 'child') {
		if (me.children.includes(other)) return 'C’est déjà un enfant';
		if (o.parents.length >= 2) return `${o.name} a déjà deux parents`;
		if (ancestors(t, of).has(other)) return 'Impossible : c’est un ancêtre';
	}
	if (kind === 'spouse') {
		if (me.spouses.includes(other)) return 'Ils sont déjà mariés';
		if (me.parents.includes(other) || me.children.includes(other))
			return 'Impossible : parent et enfant';
	}
	return null;
}
