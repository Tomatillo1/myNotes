/** Petites fonctions de texte partagées (client et serveur). */

/** Initiales d'un pseudo : « thomas_f » → « TF », « Tomatillo » → « T ». */
export function initials(username: string): string {
	const parts = username
		.replace(/[_\d]+/g, ' ')
		.trim()
		.split(/\s+|(?=[A-Z])/)
		.filter(Boolean);
	const s = (parts[0]?.[0] ?? username[0] ?? '?') + (parts[1]?.[0] ?? '');
	return s.toUpperCase();
}

/** « 1 dossier », « 3 dossiers ». */
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;
