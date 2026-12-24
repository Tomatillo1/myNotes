import { describe, expect, it } from 'vitest';
import {
	initials,
	lifespan,
	linkProblem,
	missingNote,
	relatives,
	rootAncestor,
	type Gender,
	type Tree,
	type TreePerson
} from './tree';

/** Construit un arbre à partir de liens simples (relations dans les deux sens). */
function build(
	people: [string, Gender][],
	parents: [string, string][] = [],
	spouses: [string, string][] = []
): Tree {
	const map = new Map<string, TreePerson>(
		people.map(([id, gender]) => [
			id,
			{
				id,
				name: id,
				gender,
				title: '',
				born: '',
				died: '',
				description: '',
				photo: null,
				familyId: null,
				parents: [],
				spouses: [],
				children: []
			}
		])
	);
	for (const [child, parent] of parents) {
		map.get(child)!.parents.push(parent);
		map.get(parent)!.children.push(child);
	}
	for (const [a, b] of spouses) {
		map.get(a)!.spouses.push(b);
		map.get(b)!.spouses.push(a);
	}
	return { people: [...map.values()], families: [] };
}

// Les Rois maudits (simplifié)
const T = build(
	[
		['Philippe III', 'M'],
		['Isabelle d’Aragon', 'F'],
		['Philippe IV', 'M'],
		['Jeanne', 'F'],
		['Charles de Valois', 'M'],
		['Philippe VI', 'M'],
		['Louis X', 'M'],
		['Philippe V', 'M'],
		['Isabelle', 'F'],
		['Jeanne II', 'F'],
		['Édouard III', 'M']
	],
	[
		['Philippe IV', 'Philippe III'],
		['Philippe IV', 'Isabelle d’Aragon'],
		['Charles de Valois', 'Philippe III'],
		['Charles de Valois', 'Isabelle d’Aragon'],
		['Philippe VI', 'Charles de Valois'],
		['Louis X', 'Philippe IV'],
		['Louis X', 'Jeanne'],
		['Philippe V', 'Philippe IV'],
		['Philippe V', 'Jeanne'],
		['Isabelle', 'Philippe IV'],
		['Isabelle', 'Jeanne'],
		['Jeanne II', 'Louis X'],
		['Édouard III', 'Isabelle']
	],
	[
		['Philippe III', 'Isabelle d’Aragon'],
		['Philippe IV', 'Jeanne']
	]
);
const names = (ps: TreePerson[]) => ps.map((p) => p.name);
const group = (id: string, key: string) => relatives(T, id).find((g) => g.key === key);

describe('proches calculés', () => {
	it('parents, frères et sœurs, grands-parents avec les bons libellés', () => {
		const r = relatives(T, 'Louis X');
		expect(r.map((g) => g.label)).toEqual([
			'Parents',
			'Fille',
			'Frères et sœurs',
			'Grands-parents',
			'Oncle',
			'Neveu',
			'Cousin'
		]);
		expect(names(group('Louis X', 'siblings')!.people)).toEqual(['Philippe V', 'Isabelle']);
		expect(names(group('Louis X', 'uncles')!.people)).toEqual(['Charles de Valois']);
		expect(names(group('Louis X', 'cousins')!.people)).toEqual(['Philippe VI']);
	});
	it('petits-enfants, neveux, demi-frères', () => {
		expect(names(group('Philippe IV', 'grandchildren')!.people)).toEqual([
			'Jeanne II',
			'Édouard III'
		]);
		expect(group('Philippe IV', 'grandchildren')!.label).toBe('Petits-enfants');
		expect(names(group('Philippe VI', 'cousins')!.people).sort()).toEqual([
			'Isabelle',
			'Louis X',
			'Philippe V'
		]);
		const h = build(
			[
				['P', 'M'],
				['A', 'F'],
				['B', 'F'],
				['x', 'M'],
				['y', 'M']
			],
			[
				['x', 'P'],
				['x', 'A'],
				['y', 'P'],
				['y', 'B']
			]
		);
		const r = relatives(h, 'x');
		expect(r.find((g) => g.key === 'half')!.label).toBe('Demi-frère');
		expect(r.find((g) => g.key === 'siblings')).toBeUndefined();
		expect(missingNote(r)).toBe('Sans cousins dans cet arbre');
	});
	it('note quand il manque frères et cousins', () => {
		expect(missingNote(relatives(T, 'Édouard III'))).toBe('Sans frères et sœurs dans cet arbre');
		expect(missingNote(relatives(T, 'Philippe III'))).toBe(
			'Sans frères et sœurs ni cousins dans cet arbre'
		);
	});
});

describe('outils', () => {
	it('initiales et dates', () => {
		expect(initials('Louis X le Hutin')).toBe('LX');
		expect(initials('jeanne')).toBe('J');
		expect(lifespan({ born: '1289', died: '1316', gender: 'M' })).toBe('1289 – 1316');
		expect(lifespan({ born: 'vers 1290', died: '', gender: 'F' })).toBe('née vers 1290');
		expect(lifespan({ born: '', died: '1328', gender: 'M' })).toBe('† 1328');
	});
	it('« Voir tout » part de l’ancêtre qui a le plus de descendants', () => {
		expect(rootAncestor(T, 'Jeanne II')).toBe('Philippe III');
	});
	it('liens impossibles refusés', () => {
		const pc = build(
			[
				['p', 'M'],
				['c', 'M']
			],
			[['c', 'p']]
		);
		expect(linkProblem(pc, 'parent', 'p', 'c')).toBe('Impossible : c’est un descendant');
		expect(linkProblem(T, 'parent', 'Louis X', 'Charles de Valois')).toBe(
			'Cette personne a déjà deux parents'
		);
		expect(linkProblem(pc, 'child', 'c', 'p')).toBe('Impossible : c’est un ancêtre');
		expect(linkProblem(T, 'child', 'Philippe V', 'Louis X')).toBe('Louis X a déjà deux parents');
		expect(linkProblem(T, 'spouse', 'Louis X', 'Jeanne II')).toBe('Impossible : parent et enfant');
		expect(linkProblem(T, 'spouse', 'Philippe V', 'Jeanne II')).toBeNull();
	});
});
