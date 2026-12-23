import { describe, expect, it } from 'vitest';
import { confidentText, tidy } from './ocr';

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

describe('confidentText', () => {
	it('retire les lignes peu sûres (bord de photo, charabia), garde les paragraphes', () => {
		const line = (text: string, confidence: number) => ({ text: `${text}\n`, confidence });
		expect(
			confidentText([
				{ paragraphs: [{ lines: [line('10 els lu 1 0 ; ceaonmmmm', 21)] }] },
				{
					paragraphs: [
						{ lines: [line('Les citoyens souverains', 91), line('sont une mouvance', 88)] },
						{ lines: [line('En termes français', 90), line('ee si .. -_-__ 11 Ts', 34)] }
					]
				}
			])
		).toBe('Les citoyens souverains\nsont une mouvance\n\nEn termes français');
	});
});
