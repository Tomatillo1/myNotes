/** Corbeille : dossiers et documents supprimés, gardés 30 jours. Partagé navigateur / serveur. */
import type { DocType } from '$lib/documents';

export const TRASH_DAYS = 30;
const DAY = 86_400_000;

export type TrashItem = {
	kind: 'dossier' | 'document';
	id: string;
	title: string;
	/** Document : son type et le nom de son dossier */
	docType: DocType | null;
	folderName: string;
	/** Dossier : couleur, icône et nombre de documents qui reviennent avec lui */
	color: string;
	icon: string;
	documents: number;
	deletedAt: string;
};

/** Jours restants avant l'effacement (au moins 1 tant que l'élément est là). */
export const daysLeft = (iso: string, now = Date.now()) =>
	Math.max(1, Math.ceil((new Date(iso).getTime() + TRASH_DAYS * DAY - now) / DAY));

/** Tout ce qui a été jeté avant cette date est à effacer. */
export const trashLimit = (now = Date.now()) => new Date(now - TRASH_DAYS * DAY);
