/**
 * Texte des documents : HTML nettoyé côté serveur. Seules les balises de l'éditeur passent
 * (paragraphes, titres, gras, italique, souligné, listes, citations, surligneur, couleurs,
 * tailles) ; tout le reste (scripts, liens, images, styles inconnus) est retiré. L'API (étape 6)
 * passe par le même nettoyage.
 *
 * Écrit directement sur htmlparser2 (lecteur HTML tolérant) : sanitize-html, en CommonJS,
 * ne peut pas charger htmlparser2 12 (ES module seulement) sur Vercel (ERR_REQUIRE_ESM).
 */
import { Parser } from 'htmlparser2';

const ALLOWED = new Set([
	'p',
	'h2',
	'h3',
	'strong',
	'em',
	'u',
	's',
	'mark',
	'span',
	'ul',
	'ol',
	'li',
	'blockquote',
	'br'
]);
// Titres de Word / Markdown ramenés à 2 niveaux ; b / i → strong / em
const RENAME: Record<string, string> = {
	h1: 'h2',
	h4: 'h3',
	h5: 'h3',
	h6: 'h3',
	b: 'strong',
	i: 'em',
	strike: 's',
	del: 's'
};
/** Balises jetées avec tout leur contenu. */
const DROP_CONTENT = new Set([
	'script',
	'style',
	'textarea',
	'option',
	'noscript',
	'title',
	'head',
	'iframe',
	'object',
	'svg',
	'math',
	'template'
]);

const COLOR = [
	/^#[0-9a-f]{3,8}$/i,
	/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\)$/i
];
const STYLES: Record<string, Record<string, RegExp[]>> = {
	mark: { 'background-color': COLOR },
	span: { color: COLOR, 'font-size': [/^(0\.875|1\.3)em$/] }
};

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');

/** Ne garde que les propriétés autorisées, valeurs vérifiées : « color:#c2453a;font-size:1.3em ». */
function cleanStyle(tag: string, style: string | undefined): string {
	const allowed = STYLES[tag];
	if (!allowed || !style) return '';
	const out: string[] = [];
	for (const decl of style.split(';')) {
		const i = decl.indexOf(':');
		if (i < 0) continue;
		const prop = decl.slice(0, i).trim().toLowerCase();
		const value = decl.slice(i + 1).trim();
		if (allowed[prop]?.some((re) => re.test(value))) out.push(`${prop}:${value}`);
	}
	return out.join(';');
}

function attrsOf(tag: string, a: Record<string, string>): string {
	let s = '';
	const dc = a['data-color'];
	if (tag === 'mark' && dc && COLOR.some((re) => re.test(dc))) s += ` data-color="${escAttr(dc)}"`;
	const style = cleanStyle(tag, a.style);
	if (style) s += ` style="${escAttr(style)}"`;
	if (tag === 'ol' && /^\d{1,5}$/.test(a.start ?? '')) s += ` start="${a.start}"`;
	return s;
}

/** Garde uniquement ce que l'éditeur sait afficher. 300 000 caractères maximum. */
export function cleanHtml(html: string): string {
	let out = '';
	let drop = 0;
	// Balises ouvertes : nom gardé, ou null si la balise est retirée (son texte reste)
	const stack: (string | null)[] = [];
	const parser = new Parser(
		{
			onopentag(name, attrs) {
				if (drop || DROP_CONTENT.has(name)) {
					if (DROP_CONTENT.has(name)) drop++;
					stack.push(null);
					return;
				}
				const tag = RENAME[name] ?? name;
				if (!ALLOWED.has(tag)) {
					stack.push(null);
					return;
				}
				out += `<${tag}${attrsOf(tag, attrs)}>`;
				stack.push(tag === 'br' ? null : tag);
			},
			ontext(text) {
				if (!drop) out += escText(text);
			},
			onclosetag(name) {
				const tag = stack.pop();
				if (drop && DROP_CONTENT.has(name)) drop--;
				if (tag) out += `</${tag}>`;
			}
		},
		{ decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true }
	);
	parser.write(html.slice(0, 300_000));
	parser.end();
	return out.trim();
}

const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'br', 'div']);

/** Texte brut (aperçu, recherche). */
export function toPlain(html: string): string {
	let out = '';
	let drop = 0;
	const parser = new Parser(
		{
			onopentag(name) {
				if (DROP_CONTENT.has(name)) drop++;
			},
			ontext(text) {
				if (!drop) out += text;
			},
			onclosetag(name) {
				if (drop && DROP_CONTENT.has(name)) drop--;
				if (BLOCK.has(name)) out += ' ';
			}
		},
		{ decodeEntities: true }
	);
	parser.write(html);
	parser.end();
	return out.replace(/\s+/g, ' ').trim();
}

/** Texte simple (.txt, scan) → paragraphes. */
export function textToHtml(text: string): string {
	return text
		.replace(/\r\n?/g, '\n')
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${escText(p).replace(/\n/g, '<br>')}</p>`)
		.join('');
}
