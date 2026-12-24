import { describe, expect, it } from 'vitest';
import { closest, excerpt, segments, toTerms, typos } from './search';

describe('toTerms', () => {
	it('accents, majuscules et apostrophes ignorés', () => {
		expect(toTerms('Château-Gaillard')).toEqual(['chateau', 'gaillard']);
		expect(toTerms('d’Artois')).toEqual(['artois']);
		expect(toTerms('Cœur')).toEqual(['coeur']);
		expect(toTerms('  ')).toEqual([]);
	});
});

describe('segments (surlignage)', () => {
	const on = (t: string, q: string) =>
		segments(t, toTerms(q))
			.filter((s) => s.on)
			.map((s) => s.t);
	it('garde l’écriture d’origine, débuts de mots seulement', () => {
		expect(on('Le cœur d’Évreux', 'coeur evreux')).toEqual(['cœur', 'Évreux']);
		expect(on('amarrage de Marguerite', 'mar')).toEqual(['Mar']);
		expect(
			segments('Été 1314', ['1314'])
				.map((s) => s.t)
				.join('')
		).toBe('Été 1314');
	});
	it('ne plante pas sur les signes spéciaux', () => {
		expect(on('a+b (c)', '(c) +*')).toEqual(['c']);
	});
});

describe('excerpt', () => {
	it('commence près du mot trouvé', () => {
		const e = excerpt('mot '.repeat(100) + 'Marguerite de Bourgogne ' + 'fin '.repeat(100), [
			'marguerite'
		]);
		expect(e.startsWith('…')).toBe(true);
		expect(e.indexOf('Marguerite')).toBeLessThan(45);
		expect(e.length).toBeLessThan(140);
	});
	it('texte court entier', () => expect(excerpt('Le Roi de fer', ['roi'])).toBe('Le Roi de fer'));
});

describe('closest (fautes de frappe)', () => {
	const words = ['marguerite', 'marigny', 'mahaut', 'nogaret', 'roi'];
	it('corrige', () => {
		expect(closest('margerite', words)).toBe('marguerite');
		expect(closest('nogaert', words)).toBe('nogaret');
		expect(closest('margeri', words)).toBe('marguerite');
		expect(typos('nogaert', 'nogaret')).toBe(1);
	});
	it('ne corrige pas n’importe quoi', () => {
		expect(closest('templiers', words)).toBeNull();
		expect(closest('rue', words)).toBeNull();
	});
});
