import { describe, expect, it } from 'vitest';
import {
	loginSchema,
	preferencesSchema,
	profileSchema,
	registerSchema,
	resetTokenSchema,
	safeNext
} from './validation';

describe('validation des entrées', () => {
	it("normalise l'email (minuscules, espaces)", () => {
		const r = loginSchema.parse({ email: '  Toi@Exemple.FR ', password: 'x' });
		expect(r.email).toBe('toi@exemple.fr');
	});

	it('inscription : pseudo et confirmation obligatoires', () => {
		const ok = {
			username: 'Tomatillo',
			email: 'a@b.fr',
			password: 'Encre1234',
			confirm: 'Encre1234'
		};
		expect(registerSchema.safeParse(ok).success).toBe(true);
		expect(registerSchema.safeParse({ ...ok, username: 'ab' }).success).toBe(false);
		expect(registerSchema.safeParse({ ...ok, username: '<script>' }).success).toBe(false);
		expect(registerSchema.safeParse({ ...ok, confirm: 'Autre5678' }).success).toBe(false);
	});

	it('profil : mot de passe vide = pas de changement', () => {
		const r = profileSchema.parse({ username: 'Rois_Maudits', email: 'a@b.fr' });
		expect(r.newPassword).toBe('');
	});

	it('jeton de réinitialisation : format strict', () => {
		expect(resetTokenSchema.safeParse('a'.repeat(43)).success).toBe(true);
		expect(resetTokenSchema.safeParse('../../etc').success).toBe(false);
	});
});

describe('réglages et redirections', () => {
	it('thème : clair ou sombre seulement', () => {
		expect(preferencesSchema.safeParse({ theme: 'SOMBRE' }).success).toBe(true);
		expect(preferencesSchema.safeParse({ theme: 'rose' }).success).toBe(false);
	});

	it('redirection après connexion : interne uniquement', () => {
		expect(safeNext('/profil')).toBe('/profil');
		expect(safeNext('//pirate.fr')).toBe('/');
		expect(safeNext(null)).toBe('/');
	});
});
