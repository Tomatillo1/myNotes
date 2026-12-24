import { describe, expect, it } from 'vitest';
import { match, ROUTES } from './api';

const ID = 'cmy16a8vh000108ijrd0sq5pa';

describe('API v1 : ce qui est ouvert', () => {
	it('suppressions : seulement celles-ci, jamais vider ou effacer la corbeille', () => {
		expect(
			Object.keys(ROUTES)
				.filter((r) => r.startsWith('DELETE'))
				.map((r) => r.slice(7))
				.sort()
		).toEqual([
			'documents/:id',
			'documents/:id/arbre/familles/:sub',
			'documents/:id/arbre/liens',
			'documents/:id/arbre/personnes/:sub',
			'documents/:id/carte/epingles/:sub',
			'documents/:id/relations/bulles/:sub',
			'documents/:id/relations/liens/:sub',
			'documents/:id/relations/types/:sub',
			'dossiers/:id'
		]);
	});
	it('rien sur le compte', () => {
		const all = Object.keys(ROUTES).join(' ');
		expect(all).not.toMatch(/profil|compte|email|passe|cles|avatar|session/);
	});
	it('reconnaît les adresses et vérifie les identifiants', () => {
		expect(match('GET', `documents/${ID}`)?.id).toBe(ID);
		expect(match('PATCH', `documents/${ID}/carte/epingles/${ID}`)?.sub).toBe(ID);
		expect(match('GET', 'documents/../x')).toBeNull();
		expect(match('DELETE', 'corbeille')).toBeNull();
		expect(match('DELETE', `corbeille/${ID}`)).toBeNull();
	});
});
