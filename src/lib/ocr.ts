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
		const img = await prepare(file);
		const { data } = await worker.recognize(img, {}, { text: true, blocks: true });
		const sure = data.blocks ? confidentText(data.blocks) : '';
		// Rien d'assez sûr : on rend quand même ce qui a été lu (la relecture permet de corriger)
		return tidy(sure.trim() ? sure : data.text);
	} finally {
		await worker.terminate();
	}
}

type Word = { text: string; confidence: number };
type Line = { text: string; confidence: number; words?: Word[] };
type Block = { paragraphs: { lines: Line[] }[] };

/** Mot fait seulement de ponctuation / traits parasites (bord de photo, ombre, puce mal lue). */
const JUNK = /^[^\p{L}\p{N}«»“”"([—–€$%]+$/u;
/** Puce « • » lue comme une lettre seule devant une majuscule. */
const BULLET = /^[eoO•»*°·◦▪-]$/;

/**
 * Garde les lignes fiables et les nettoie. Une ligne est gardée si Tesseract en est sûr (≥ 60 %)
 * OU si la moitié de ses mots le sont (≥ 45 %) : une puce mal lue ou un « | » au bord faisait
 * chuter la note de lignes parfaitement lues (photo du guide : 6 lignes perdues sur 12).
 * Le charabia (bord d'écran, ligne coupée, reflets) n'a presque aucun mot sûr : il reste écarté.
 * Puis : ponctuation parasite retirée aux bouts, puces rendues en « • ».
 * Lignes séparées par un retour, paragraphes par une ligne vide (comme le texte de Tesseract).
 */
export function confidentText(blocks: Block[], min = 60, wordMin = 45): string {
	return blocks
		.flatMap((b) => b.paragraphs)
		.map((p) =>
			p.lines
				.map((l) => lineText(l, min, wordMin))
				.filter(Boolean)
				.join('\n')
		)
		.filter(Boolean)
		.join('\n\n');
}

function lineText(l: Line, min: number, wordMin: number): string {
	const words = l.words?.filter((w) => w.text.trim());
	if (!words?.length) return l.confidence >= min ? l.text.trim() : '';
	const sure = words.filter((w) => w.confidence >= wordMin).length / words.length;
	if (l.confidence < min && sure < 0.5) return '';
	const ws = [...words];
	const last = () => ws[ws.length - 1];
	while (
		ws.length &&
		(JUNK.test(last().text) || (last().text.length === 1 && last().confidence < 60))
	)
		ws.pop();
	let bullet = false;
	while (ws.length > 1) {
		const t = ws[0].text;
		if (BULLET.test(t) && /^\p{Lu}/u.test(ws[1].text)) bullet = true;
		else if (!JUNK.test(t)) break;
		ws.shift();
	}
	if (!ws.length || (ws.length === 1 && JUNK.test(ws[0].text))) return '';
	return (bullet ? '• ' : '') + ws.map((w) => w.text.trim()).join(' ');
}

/**
 * Prépare la photo : réduite à 2 000 px de côté, en niveaux de gris, et **lumière égalisée**
 * (chaque point divisé par le fond = la photo très floutée). Sans ça, une photo d'écran ou de
 * page avec un reflet au centre et des bords gris perdait les débuts et fins de lignes.
 * Mesuré sur une photo d'écran : 72 % des mots retrouvés → 95 %.
 */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
	const img = await loadImage(file);
	const c = document.createElement('canvas');
	try {
		const r = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
		c.width = Math.round(img.naturalWidth * r);
		c.height = Math.round(img.naturalHeight * r);
		const x = c.getContext('2d', { willReadFrequently: true })!;
		x.imageSmoothingQuality = 'high';
		x.drawImage(img, 0, 0, c.width, c.height);
	} finally {
		releaseImage(img);
	}
	const { width: w, height: h } = c;
	// Fond = photo très floutée. Pas de ctx.filter (Safari / iPhone l'ignore : le fond était la
	// photo elle-même, l'image devenait toute blanche et le scan ne trouvait plus rien) :
	// réductions successives de moitié jusqu'à ~32-64 px, puis agrandissement lissé.
	const bg = document.createElement('canvas');
	bg.width = w;
	bg.height = h;
	const bx = bg.getContext('2d', { willReadFrequently: true })!;
	bx.imageSmoothingQuality = 'high';
	bx.drawImage(shrinkHalves(c, 32), 0, 0, w, h);
	const B = bx.getImageData(0, 0, w, h).data;
	const x = c.getContext('2d', { willReadFrequently: true })!;
	const im = x.getImageData(0, 0, w, h);
	const d = im.data;
	for (let i = 0; i < d.length; i += 4) {
		const v = lum(d[i], d[i + 1], d[i + 2]) / Math.max(1, lum(B[i], B[i + 1], B[i + 2]));
		d[i] = d[i + 1] = d[i + 2] = Math.min(255, v * 235);
	}
	x.putImageData(im, 0, 0);
	bg.width = bg.height = 0;
	return c;
}

/** Réduit de moitié en moitié (lissé à chaque fois = flou large et propre) jusqu'à `target` px. */
function shrinkHalves(c: HTMLCanvasElement, target: number): HTMLCanvasElement {
	let src = c;
	let w = c.width;
	let h = c.height;
	while (Math.max(w, h) / 2 >= target) {
		w = Math.max(1, Math.round(w / 2));
		h = Math.max(1, Math.round(h / 2));
		const t = document.createElement('canvas');
		t.width = w;
		t.height = h;
		const tx = t.getContext('2d')!;
		tx.imageSmoothingQuality = 'high';
		tx.drawImage(src, 0, 0, w, h);
		src = t;
	}
	return src;
}

/** Gris qui rend le texte bleu (liens) aussi foncé que le noir. */
const lum = (r: number, g: number, b: number) =>
	Math.min(r, g, b) * 0.5 + (0.299 * r + 0.587 * g + 0.114 * b) * 0.5;

/**
 * Remet en forme le texte d'une page de livre : les retours à la ligne au milieu d'une phrase
 * sont recollés (mots coupés par un tiret aussi), les paragraphes gardés.
 */
export function tidy(raw: string): string {
	return (
		raw
			.replace(/\r/g, '')
			// Une puce commence toujours un nouveau paragraphe
			.replace(/\s*\n\s*(?=• )/g, '\n\n')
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
				if (prev && !p.startsWith('• ') && !/[.!?:;»"”…)]$/.test(prev))
					acc[acc.length - 1] = `${prev} ${p}`;
				else acc.push(p);
				return acc;
			}, [])
			.join('\n\n')
	);
}
