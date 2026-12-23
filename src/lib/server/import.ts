/**
 * Import de fichiers dans un dossier : Word (.docx), texte (.txt), Markdown (.md).
 * Chaque fichier devient un document Texte. On garde titres, gras, italique, souligné,
 * listes ; les images, tableaux complexes, polices et couleurs de Word sont retirés.
 */
import mammoth from 'mammoth';
import { marked } from 'marked';
import { DomainError } from '$lib/server/errors';
import { cleanHtml, textToHtml } from '$lib/server/html';

export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export type Imported = { title: string; html: string; images: number };

/** Titre du document = nom du fichier sans extension. */
const titleOf = (name: string) =>
	name
		.replace(/\.[^.]+$/, '')
		.replace(/[_]+/g, ' ')
		.trim()
		.slice(0, 120) || 'Sans titre';

export async function importFile(file: File): Promise<Imported> {
	const name = file.name || 'document';
	const ext = name.toLowerCase().split('.').pop() ?? '';
	if (file.size > IMPORT_MAX_BYTES)
		throw new DomainError(400, `${name} : fichier trop lourd (10 Mo maximum)`);
	if (ext === 'docx') {
		const buffer = Buffer.from(await file.arrayBuffer());
		let raw: string;
		try {
			// Souligné ignoré par défaut par mammoth : on le garde (barré aussi)
			raw = (await mammoth.convertToHtml({ buffer }, { styleMap: ['u => u', 'strike => s'] }))
				.value;
		} catch {
			throw new DomainError(400, `${name} : fichier Word illisible`);
		}
		const images = (raw.match(/<img\b/gi) ?? []).length;
		return { title: titleOf(name), html: cleanHtml(raw), images };
	}
	if (ext === 'md' || ext === 'markdown') {
		const text = await file.text();
		const images = (text.match(/!\[[^\]]*\]\([^)]*\)/g) ?? []).length;
		return { title: titleOf(name), html: cleanHtml(await marked.parse(text)), images };
	}
	if (ext === 'txt' || file.type === 'text/plain') {
		return { title: titleOf(name), html: textToHtml(await file.text()), images: 0 };
	}
	if (ext === 'doc')
		throw new DomainError(
			400,
			`${name} : ancien format Word. Dans Word : Fichier › Enregistrer sous › .docx`
		);
	if (ext === 'pages')
		throw new DomainError(400, `${name} : fichier Pages. Dans Pages : Fichier › Exporter › Word`);
	throw new DomainError(400, `${name} : format non pris en charge (Word .docx, .txt ou .md)`);
}
