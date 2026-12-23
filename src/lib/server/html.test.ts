import { describe, expect, it } from 'vitest';
import { cleanHtml, textToHtml, toPlain } from './html';

describe('cleanHtml', () => {
	it('garde la mise en forme de l’éditeur', () => {
		const h =
			'<h2>Mars</h2><p><strong>18 mars</strong> : <em>Molay</em> <u>brûlé</u> <mark data-color="rgba(250, 204, 21, 0.38)" style="background-color: rgba(250, 204, 21, 0.38)">maudit</mark> <span style="color: #c2453a; font-size: 1.3em">rouge</span></p><ul><li><p>a</p></li></ul><blockquote><p>« Maudits ! »</p></blockquote>';
		expect(cleanHtml(h)).toBe(
			h
				.replace('style="background-color: ', 'style="background-color:')
				.replace('color: #c2453a; font-size: 1.3em', 'color:#c2453a;font-size:1.3em')
		);
	});
	it('retire scripts, liens, images, styles et attributs inconnus', () => {
		const h = cleanHtml(
			'<p onclick="x()">a<script>alert(1)</script><img src=x onerror=y><a href="javascript:z">lien</a><span style="position: fixed; color: red; font-size: 80px">b</span></p><iframe src="//x"></iframe>'
		);
		expect(h).toBe('<p>alien<span>b</span></p>');
	});
	it('jette le contenu des scripts, garde le texte des balises inconnues, ré-échappe', () => {
		expect(
			cleanHtml(
				'<div><script>if (a < b) alert(1)</script>1 &lt; 2 &amp; <b>3</b></div><svg><text>x</text></svg>'
			)
		).toBe('1 &lt; 2 &amp; <strong>3</strong>');
		expect(cleanHtml('<mark data-color="red;x" style="background-color: url(x)">a</mark>')).toBe(
			'<mark>a</mark>'
		);
	});
	it('ramène les titres de Word à 2 niveaux', () => {
		expect(cleanHtml('<h1>A</h1><h4>B</h4><b>c</b><i>d</i>')).toBe(
			'<h2>A</h2><h3>B</h3><strong>c</strong><em>d</em>'
		);
	});
});

describe('toPlain / textToHtml', () => {
	it('texte brut lisible', () => {
		expect(toPlain('<h2>Mars</h2><p>Jacques &amp; Philippe</p><ul><li>a</li><li>b</li></ul>')).toBe(
			'Mars Jacques & Philippe a b'
		);
	});
	it('paragraphes et échappement', () => {
		expect(textToHtml('Ligne 1\nLigne 2\n\n<b>x</b>')).toBe(
			'<p>Ligne 1<br>Ligne 2</p><p>&lt;b&gt;x&lt;/b&gt;</p>'
		);
	});
});
