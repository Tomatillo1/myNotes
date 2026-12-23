/**
 * Texte des documents : HTML nettoyé côté serveur. Seules les balises de l'éditeur passent
 * (paragraphes, titres, gras, italique, souligné, listes, citations, surligneur, couleurs,
 * tailles) ; tout le reste (scripts, liens, images, styles inconnus) est retiré. L'API (étape 6)
 * passe par le même nettoyage.
 */
import sanitizeHtml from 'sanitize-html';

const COLOR = [
	/^#[0-9a-f]{3,8}$/i,
	/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\)$/i
];

const OPTIONS: sanitizeHtml.IOptions = {
	allowedTags: [
		'p',
		'h2',
		'h3',
		'strong',
		'b',
		'em',
		'i',
		'u',
		's',
		'mark',
		'span',
		'ul',
		'ol',
		'li',
		'blockquote',
		'br'
	],
	allowedAttributes: { mark: ['style', 'data-color'], span: ['style'], ol: ['start'] },
	allowedStyles: {
		mark: { 'background-color': COLOR },
		span: { color: COLOR, 'font-size': [/^(0\.875|1\.3)em$/] }
	},
	// Titres de Word / Markdown : h1 → titre, h4-h6 → sous-titre
	transformTags: {
		h1: 'h2',
		h4: 'h3',
		h5: 'h3',
		h6: 'h3',
		strong: 'strong',
		b: 'strong',
		i: 'em'
	},
	disallowedTagsMode: 'discard',
	nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'title', 'head']
};

/** Garde uniquement ce que l'éditeur sait afficher. 300 000 caractères maximum. */
export function cleanHtml(html: string): string {
	return sanitizeHtml(html.slice(0, 300_000), OPTIONS).trim();
}

/** Texte brut (aperçu, recherche). */
export function toPlain(html: string): string {
	return sanitizeHtml(html.replace(/<\/(p|h2|h3|li|blockquote)>|<br\s*\/?>/gi, '$& '), {
		allowedTags: [],
		allowedAttributes: {}
	})
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/\s+/g, ' ')
		.trim();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texte simple (.txt, scan) → paragraphes. */
export function textToHtml(text: string): string {
	return text
		.replace(/\r\n?/g, '\n')
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
		.join('');
}
