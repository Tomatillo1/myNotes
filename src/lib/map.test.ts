import { describe, expect, it } from 'vitest';
import { dateKey, parsePlaces, sortPins, type PinT } from './map';

const pin = (name: string, date = ''): PinT => ({
	id: name,
	name,
	date,
	note: '',
	color: 'bleu',
	lat: 0,
	lng: 0
});

describe('dateKey (dates en texte libre)', () => {
	it('lit les années, siècles et dates avant J.-C.', () => {
		expect(dateKey('1314')).toBe(1314);
		expect(dateKey('vers 1290')).toBe(1290);
		expect(dateKey('XIVe siècle')).toBe(1300);
		expect(dateKey('52 av. J.-C.')).toBe(-52);
		expect(dateKey('')).toBeNull();
		expect(dateKey('au printemps')).toBeNull();
	});
	it('range les jours d’une même année', () => {
		const d = ['18 mars 1314', '1er novembre 1314', '29 novembre 1314', '1315'].map(
			(x) => dateKey(x)!
		);
		expect([...d].sort((a, b) => a - b)).toEqual(d);
	});
});

describe('sortPins', () => {
	const pins = [
		pin('Paris', '1314'),
		pin('Écosse'),
		pin('Anagni', '1303'),
		pin('Courtrai', '1302')
	];
	const names = (by: 'ajout' | 'nom' | 'date') => sortPins(pins, by).map((p) => p.name);
	it('ajout, nom (accents ignorés), date (sans date à la fin)', () => {
		expect(names('ajout')).toEqual(['Paris', 'Écosse', 'Anagni', 'Courtrai']);
		expect(names('nom')).toEqual(['Anagni', 'Courtrai', 'Écosse', 'Paris']);
		expect(names('date')).toEqual(['Courtrai', 'Anagni', 'Paris', 'Écosse']);
	});
});

describe('parsePlaces', () => {
	const f = (properties: Record<string, unknown>, lng: number, lat: number) => ({
		properties,
		geometry: { coordinates: [lng, lat] as [number, number] }
	});
	it('sans doublon, les rues après les vrais lieux', () => {
		const r = parsePlaces([
			f({ name: 'Rue de Courtrai', osm_key: 'highway', city: 'Lille', country: 'France' }, 3, 50.6),
			f(
				{
					name: 'Courtrai',
					osm_key: 'boundary',
					city: 'Courtrai',
					state: 'Flandre',
					country: 'Belgique'
				},
				3.26,
				50.82
			),
			f({ name: 'Courtrai', osm_key: 'place', country: 'Belgique' }, 3.27, 50.83),
			f({ osm_key: 'place' }, 1, 1)
		]);
		expect(r.map((x) => [x.name, x.where])).toEqual([
			['Courtrai', 'Flandre, Belgique'],
			['Rue de Courtrai', 'Lille, France']
		]);
	});
});
