/**
 * Photos côté navigateur : lecture du fichier choisi, recadrage / réduction dans un canvas,
 * envoi au serveur (POST /images). Les iPhone convertissent les HEIC en JPEG à la sélection.
 */
export type PhotoKind = 'FOLDER' | 'DOCUMENT' | 'PERSON';
export type Uploaded = { id: string; url: string; width: number; height: number };

/** Charge une image (fichier) en élément <img> décodé, orientation EXIF appliquée. */
export function loadImage(file: Blob): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Image illisible'));
		};
		img.src = url;
	});
}

export function releaseImage(img: HTMLImageElement | null) {
	if (img?.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
}

function toBlob(canvas: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Image impossible à créer'))),
			'image/jpeg',
			quality
		)
	);
}

/** Zone source (en pixels de l'image) → image de sortie w×h. */
export async function cropTo(
	img: HTMLImageElement,
	src: { x: number; y: number; w: number; h: number },
	out: { w: number; h: number }
): Promise<Blob> {
	const c = document.createElement('canvas');
	c.width = out.w;
	c.height = out.h;
	const ctx = c.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, out.w, out.h);
	ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, out.w, out.h);
	return toBlob(c);
}

/** Réduit une photo (document Image) à `max` px de côté, sans recadrage. */
export async function downscale(img: HTMLImageElement, max = 1600): Promise<Blob> {
	const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
	const w = Math.round(img.naturalWidth * r);
	const h = Math.round(img.naturalHeight * r);
	return cropTo(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, { w, h });
}

export async function uploadPhoto(blob: Blob, kind: PhotoKind): Promise<Uploaded> {
	const form = new FormData();
	form.append('kind', kind);
	form.append('file', new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' }));
	const r = await fetch('/images', { method: 'POST', body: form });
	if (!r.ok) {
		const msg = (await r.json().catch(() => null))?.message;
		throw new Error(msg ?? 'Envoi de la photo impossible, réessaie.');
	}
	return r.json();
}
