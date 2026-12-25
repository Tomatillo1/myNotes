import { describe, expect, it } from 'vitest';
import { dataPath, withinBudget } from './offline-list';

describe('copie hors ligne', () => {
	it('adresse des données', () => {
		expect(dataPath('/')).toBe('/__data.json');
		expect(dataPath('/?tri=az')).toBe('/__data.json?tri=az');
		expect(dataPath('/dossiers/a/b')).toBe('/dossiers/a/b/__data.json');
	});
	it('photos : on s’arrête à la limite', () => {
		const im = [1, 2, 3].map((n) => ({ url: `/${n}`, bytes: 40 }));
		expect(withinBudget(im, 100).map((i) => i.url)).toEqual(['/1', '/2']);
	});
});
