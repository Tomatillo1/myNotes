/** Copie hors ligne : ce que le serveur annonce à l'appli. Partagé navigateur / serveur. */
export type CopyList = {
	user: string;
	docs: number;
	/** Pages à garder et leur empreinte */
	pages: { path: string; v: string }[];
	/** Photos à garder, les plus importantes d'abord, avec leur poids */
	images: { url: string; bytes: number }[];
};

/** Place maximum des photos sur l'appareil (environ 1 500 photos). */
export const IMAGE_BUDGET = 250 * 1024 * 1024;

/** Photos qui tiennent dans la limite, dans l'ordre reçu. */
export function withinBudget(images: CopyList['images'], max = IMAGE_BUDGET) {
	let sum = 0;
	return images.filter((i) => (sum += i.bytes) <= max);
}

/** Adresse des données d'une page : « /dossiers/x?tri=az » → « /dossiers/x/__data.json?tri=az ». */
export function dataPath(path: string) {
	const [p, q] = path.split('?');
	return `${p === '/' ? '' : p}/__data.json${q ? `?${q}` : ''}`;
}

export const megas = (bytes: number) =>
	`${Math.max(0.1, bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: bytes < 1e7 ? 1 : 0 })} Mo`;
