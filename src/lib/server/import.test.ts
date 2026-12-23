import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importFile } from './import';

const file = (name: string, body: string | Uint8Array<ArrayBuffer>) => new File([body], name);

describe('importFile', () => {
	it('Word : titres, gras, italique, souligné gardés ; police et couleur retirées', async () => {
		const r = await importFile(
			file('Le_Roi de fer.docx', new Uint8Array(readFileSync('test/fixtures/roi-de-fer.docx')))
		);
		expect(r.title).toBe('Le Roi de fer');
		expect(r.html).toBe(
			'<h2>Le Roi de fer</h2><p><strong>Philippe IV </strong>dit le Bel, <em>roi de France</em>.</p><p><u>Souligné</u></p>'
		);
	});
	it('Markdown : mise en forme gardée, images comptées et retirées', async () => {
		const r = await importFile(
			file('Citations.md', '# Titre\n\n> **Maudits**\n\n- *un*\n\n![x](y.png)')
		);
		expect(r.html).toContain('<h2>Titre</h2>');
		expect(r.html).toContain('<blockquote>');
		expect(r.html).toContain('<li><em>un</em></li>');
		expect(r.html).not.toContain('img');
		expect(r.images).toBe(1);
	});
	it('Texte simple : paragraphes, rien n’est interprété', async () => {
		const r = await importFile(file('notes.txt', 'a\nb\n\n<b>c</b>'));
		expect(r.html).toBe('<p>a<br>b</p><p>&lt;b&gt;c&lt;/b&gt;</p>');
	});
	it('formats refusés avec une explication', async () => {
		await expect(importFile(file('vieux.doc', 'x'))).rejects.toThrow(/\.docx/);
		await expect(importFile(file('photo.png', 'x'))).rejects.toThrow(/non pris en charge/);
	});
});
