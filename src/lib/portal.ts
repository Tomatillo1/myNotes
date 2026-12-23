/**
 * Déplace un élément à la fin de <body> : une vue plein écran ouverte depuis une feuille
 * (recadrage photo) n'est plus enfermée dans la feuille (transform, overflow).
 */
export function portal(node: HTMLElement) {
	document.body.appendChild(node);
	return {
		destroy() {
			node.remove();
		}
	};
}
