import { describe, expect, it } from 'vitest';
import { match, ROUTES } from './api';

const ID = 'cmy16a8vh000108ijrd0sq5pa';

describe('API v1 : ce qui est ouvert', () => {
	it('aucune suppression définitive : seuls dossiers et documents (corbeille)', () => {
		expect(Object.keys(ROUTES).filter((r) => r.startsWith('DELETE'))).toEqual([
			'DELETE dossiers/:id',
			'DELETE documents/:id'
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
		expect(match('DELETE', `documents/${ID}/carte/epingles/${ID}`)).toBeNull();
	});
});
