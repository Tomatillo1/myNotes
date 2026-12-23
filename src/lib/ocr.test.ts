import { describe, expect, it } from 'vitest';
import { tidy } from './ocr';

describe('tidy (texte scanné)', () => {
	it('recolle les lignes et les mots coupés, garde les paragraphes', () => {
		expect(tidy('Le grand maître du Tem-\nple fut brûlé\nsur l’île.\n\nSecond  paragraphe\n')).toBe(
			'Le grand maître du Temple fut brûlé sur l’île.\n\nSecond paragraphe'
		);
	});
	it('lignes espacées : recollées jusqu’à la fin de la phrase', () => {
		expect(
			tidy('Jacques de Molay fut brûlé sur l’île aux\n\nJuifs en 1314.\n\nNouveau paragraphe.')
		).toBe('Jacques de Molay fut brûlé sur l’île aux Juifs en 1314.\n\nNouveau paragraphe.');
	});
});
