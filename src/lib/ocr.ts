/**
 * Scan de texte (OCR) sur le téléphone, avec Tesseract.js servi par l'appli (dossier /ocr :
 * moteur + modèle français, ~5 Mo téléchargés au premier scan puis gardés par le navigateur).
 * Gratuit, sans IA générative, la photo ne quitte pas l'appareil.
 */
import { loadImage, releaseImage } from '$lib/photo';

/** Photo → texte reconnu (paragraphes séparés par une ligne vide). */
export async function scanText(
	file: Blob,
	onprogress?: (p: number, step: string) => void
): Promise<string> {
	const { createWorker, OEM } = await import('tesseract.js');
	const base = `${location.origin}/ocr`;
	const worker = await createWorker('fra', OEM.LSTM_ONLY, {
		workerPath: `${base}/worker.min.js`,
		corePath: base,
		langPath: base,
		gzip: false,
		logger: (m) => {
			if (!onprogress) return;
			if (m.status === 'recognizing text') onprogress(m.progress, 'Lecture du texte…');
			else onprogress(0, 'Préparation (la première fois, ~6 Mo)…');
		}
	});
	try {
		const img = await shrink(file);
		const { data } = await worker.recognize(img);
		return tidy(data.text);
	} finally {
		await worker.terminate();
	}
}

/** Réduit la photo (2 000 px de côté) : plus rapide, aussi précis pour du texte imprimé. */
async function shrink(file: Blob): Promise<Blob | HTMLCanvasElement> {
	const img = await loadImage(file);
	try {
		const r = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
		const c = document.createElement('canvas');
		c.width = Math.round(img.naturalWidth * r);
		c.height = Math.round(img.naturalHeight * r);
		c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
		return c;
	} finally {
		releaseImage(img);
	}
}

/**
 * Remet en forme le texte d'une page de livre : les retours à la ligne au milieu d'une phrase
 * sont recollés (mots coupés par un tiret aussi), les paragraphes gardés.
 */
export function tidy(raw: string): string {
	return (
		raw
			.replace(/\r/g, '')
			.split(/\n\s*\n/)
			.map((p) =>
				p
					.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
					.replace(/\s*\n\s*/g, ' ')
					.replace(/ {2,}/g, ' ')
					.trim()
			)
			.filter((p) => p.length > 1)
			// Lignes espacées lues comme des paragraphes : on recolle tant que la phrase n'est pas finie
			.reduce<string[]>((acc, p) => {
				const prev = acc.at(-1);
				if (prev && !/[.!?:;»"”…)]$/.test(prev)) acc[acc.length - 1] = `${prev} ${p}`;
				else acc.push(p);
				return acc;
			}, [])
			.join('\n\n')
	);
}
