/**
 * Scan de texte (OCR) sur le téléphone, avec Tesseract.js servi par l'appli (dossier /ocr :
 * moteur + modèle français, ~5 Mo téléchargés au premier scan puis gardés par le navigateur).
 * Gratuit, sans IA générative, la photo ne quitte pas l'appareil.
 */
import { loadImage, releaseImage } from '$lib/photo';

/** Coins du cadre choisi sur la photo (haut-gauche, haut-droit, bas-droit, bas-gauche), de 0 à 1. */
export type Quad = [number, number][];

type OcrWorker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;

// Moteur gardé prêt entre deux scans (le démarrer coûtait ~1 s à chaque fois), libéré après
// 2 minutes sans scan. Il est lancé dès l'ouverture du cadrage : prêt quand on touche « Lire ».
let workerP: Promise<OcrWorker> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let progress: ((p: number, step: string) => void) | undefined;

function getWorker(): Promise<OcrWorker> {
	clearTimeout(idle);
	workerP ??= (async () => {
		const { createWorker, OEM } = await import('tesseract.js');
		const base = `${location.origin}/ocr`;
		return createWorker('fra', OEM.LSTM_ONLY, {
			workerPath: `${base}/worker.min.js`,
			corePath: base,
			langPath: base,
			gzip: false,
			logger: (m) => {
				if (!progress) return;
				if (m.status === 'recognizing text') progress(m.progress, 'Lecture du texte…');
				else progress(0, 'Préparation (la première fois, ~6 Mo)…');
			}
		});
	})().catch((e) => {
		workerP = null;
		throw e;
	});
	return workerP;
}

function releaseLater() {
	clearTimeout(idle);
	idle = setTimeout(() => {
		const w = workerP;
		workerP = null;
		void w?.then((x) => x.terminate()).catch(() => {});
	}, 120_000);
}

/** Démarre le moteur en avance (ouverture du cadrage) ; sans effet s'il tourne déjà. */
export function warmOcr() {
	getWorker()
		.then(releaseLater)
		.catch(() => {});
}

/**
 * Photo → texte reconnu (paragraphes séparés par une ligne vide). Avec `quad`, seule la zone
 * encadrée est lue, redressée (photo prise de biais = page remise à plat).
 */
export async function scanText(
	file: Blob,
	onprogress?: (p: number, step: string) => void,
	quad?: Quad
): Promise<string> {
	progress = onprogress;
	try {
		const [worker, img] = await Promise.all([getWorker(), prepare(file, quad)]);
		const { data } = await worker.recognize(img, {}, { text: true, blocks: true });
		const sure = data.blocks ? confidentText(data.blocks) : '';
		// Rien d'assez sûr : on rend quand même ce qui a été lu (la relecture permet de corriger)
		return tidy(sure.trim() ? sure : data.text);
	} catch (e) {
		// Moteur dans un état inconnu : on repartira d'un neuf
		const w = workerP;
		workerP = null;
		void w?.then((x) => x.terminate()).catch(() => {});
		throw e;
	} finally {
		progress = undefined;
		if (workerP) releaseLater();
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
async function prepare(file: Blob, quad?: Quad): Promise<HTMLCanvasElement> {
	const img = await loadImage(file);
	let c = document.createElement('canvas');
	try {
		// Avec un cadre : photo gardée plus grande (3 000 px) pour que la zone choisie reste nette
		const r = Math.min(1, (quad ? 3000 : 2000) / Math.max(img.naturalWidth, img.naturalHeight));
		c.width = Math.round(img.naturalWidth * r);
		c.height = Math.round(img.naturalHeight * r);
		const x = c.getContext('2d', { willReadFrequently: true })!;
		x.imageSmoothingQuality = 'high';
		x.drawImage(img, 0, 0, c.width, c.height);
	} finally {
		releaseImage(img);
	}
	if (quad) {
		const out = warp(c, quad);
		c.width = c.height = 0;
		c = out;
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

/**
 * Redresse la zone encadrée : chaque point du rectangle final va chercher sa couleur dans le
 * quadrilatère de la photo (transformation projective, lissage bilinéaire). Le texte petit est
 * agrandi (jusqu'à ×2,5, 2 000 px au plus) : Tesseract lit mieux des lettres assez hautes.
 */
function warp(src: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
	const sw = src.width;
	const sh = src.height;
	const P = quad.map(([u, v]) => [u * sw, v * sh]);
	const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
	const W0 = Math.max(dist(P[0], P[1]), dist(P[3], P[2]));
	const H0 = Math.max(dist(P[0], P[3]), dist(P[1], P[2]));
	const k = Math.min(2.5, 2000 / Math.max(W0, H0, 1));
	const W = Math.max(1, Math.round(W0 * k));
	const H = Math.max(1, Math.round(H0 * k));
	const m = squareToQuad(P);
	const S = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, sw, sh).data;
	const out = document.createElement('canvas');
	out.width = W;
	out.height = H;
	const ox = out.getContext('2d', { willReadFrequently: true })!;
	const im = ox.createImageData(W, H);
	const D = im.data;
	for (let j = 0; j < H; j++) {
		const v = (j + 0.5) / H;
		for (let i = 0; i < W; i++) {
			const u = (i + 0.5) / W;
			const z = m.g * u + m.h * v + 1;
			const x = Math.min(sw - 1.001, Math.max(0, (m.a * u + m.b * v + m.c) / z - 0.5));
			const y = Math.min(sh - 1.001, Math.max(0, (m.d * u + m.e * v + m.f) / z - 0.5));
			const x0 = x | 0;
			const y0 = y | 0;
			const fx = x - x0;
			const fy = y - y0;
			const p = (y0 * sw + x0) * 4;
			const q = p + sw * 4;
			const o = (j * W + i) * 4;
			for (let ch = 0; ch < 3; ch++) {
				const top = S[p + ch] + (S[p + 4 + ch] - S[p + ch]) * fx;
				const bot = S[q + ch] + (S[q + 4 + ch] - S[q + ch]) * fx;
				D[o + ch] = top + (bot - top) * fy;
			}
			D[o + 3] = 255;
		}
	}
	ox.putImageData(im, 0, 0);
	return out;
}

/** Carré unité → quadrilatère (haut-gauche, haut-droit, bas-droit, bas-gauche) : Heckbert. */
export function squareToQuad(P: number[][]) {
	const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P;
	const dx1 = x1 - x2;
	const dx2 = x3 - x2;
	const dx3 = x0 - x1 + x2 - x3;
	const dy1 = y1 - y2;
	const dy2 = y3 - y2;
	const dy3 = y0 - y1 + y2 - y3;
	const den = dx1 * dy2 - dx2 * dy1;
	const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0;
	const h = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
	return {
		a: x1 - x0 + g * x1,
		b: x3 - x0 + h * x3,
		c: x0,
		d: y1 - y0 + g * y1,
		e: y3 - y0 + h * y3,
		f: y0,
		g,
		h
	};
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
