import { describe, expect, it } from 'vitest';
import { bubbleInitials, linkIssue, linksOf, placeNew, type Graph } from './relations';

const g: Graph = {
	nodes: [
		{ id: 'p', name: 'Philippe IV', description: '', color: 'bleu', photo: null, x: 0, y: 0 },
		{ id: 'n', name: 'Nogaret', description: '', color: 'ardoise', photo: null, x: 200, y: 0 },
		{ id: 'm', name: 'Marigny', description: '', color: 'ardoise', photo: null, x: -200, y: 0 }
	],
	types: [
		{ id: 'al', name: 'Allié', color: 'vert', style: 'DOUBLE', arrow: 'AUCUNE' },
		{ id: 'tr', name: 'A trahi', color: 'rose', style: 'TIRETS', arrow: 'UN_SENS' },
		{ id: 'am', name: 'Amour', color: 'prune', style: 'PLEIN', arrow: 'DEUX_SENS' }
	],
	links: [
		{ id: 'l1', from: 'p', to: 'n', typeId: 'al', note: '' },
		{ id: 'l2', from: 'm', to: 'p', typeId: 'tr', note: '1314' }
	]
};

describe('bubbleInitials (maquette)', () => {
	it('« Ma » pour un nom, « PI » pour deux mots, particules ignorées', () => {
		expect(bubbleInitials('Marigny')).toBe('Ma');
		expect(bubbleInitials('Philippe IV')).toBe('PI');
		expect(bubbleInitials("Robert d'Artois")).toBe('RA');
		expect(bubbleInitials('Guillaume de Nogaret')).toBe('GN');
		expect(bubbleInitials('  ')).toBe('?');
	});
});

describe('linksOf (fiche)', () => {
	it('sens vu depuis la bulle', () => {
		const p = linksOf(g, 'p');
		expect(p.map((x) => [x.type.name, x.other.name, x.dir])).toEqual([
			['A trahi', 'Marigny', 'in'],
			['Allié', 'Nogaret', 'none']
		]);
		expect(linksOf(g, 'm')[0].dir).toBe('out');
	});
});

describe('linkIssue', () => {
	it('refuse soi-même et les doublons (sans flèche : dans les deux sens)', () => {
		expect(linkIssue(g, 'p', 'p', 'al')).toMatch(/elle-même/);
		expect(linkIssue(g, 'n', 'p', 'al')).toBe('Ce lien existe déjà');
		expect(linkIssue(g, 'p', 'n', 'am')).toBeNull();
	});
	it('un sens : l’inverse est un autre lien', () => {
		expect(linkIssue(g, 'p', 'm', 'tr')).toBeNull();
		expect(linkIssue(g, 'm', 'p', 'tr')).toBe('Ce lien existe déjà');
		expect(linkIssue(g, 'm', 'p', 'tr', 'l2')).toBeNull();
	});
	it('type manquant', () => {
		expect(linkIssue(g, 'p', 'n', 'zz')).toMatch(/type/);
	});
});

describe('placeNew', () => {
	it('près de la bulle liée, à l’écart des autres', () => {
		const at = placeNew(g, 'p');
		expect(Math.hypot(at.x, at.y)).toBeGreaterThan(150);
		for (const n of g.nodes) expect(Math.hypot(n.x - at.x, n.y - at.y)).toBeGreaterThan(100);
	});
	it('sans lien : à droite du dessin ; premier : au centre', () => {
		expect(placeNew(g).x).toBeGreaterThan(200);
		expect(placeNew({ nodes: [], types: [], links: [] })).toEqual({ x: 0, y: 0 });
	});
});
