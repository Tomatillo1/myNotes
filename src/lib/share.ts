/** Aperçu d'un lien partagé (WhatsApp, Instagram, Messages…) : balises Open Graph. */
export type Share = { title: string; description: string };

export const DEFAULT_SHARE: Share = {
	title: 'myNotes',
	description: 'Tes notes de lecture rangées : dossiers, textes, arbres généalogiques, cartes.'
};
