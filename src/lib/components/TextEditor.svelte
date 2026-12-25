<script lang="ts" module>
	export type EditorApi = {
		insertText: (text: string) => void;
		setContent: (html: string) => void;
		focus: () => void;
		/** Montre le premier passage qui contient ces mots (surligné jusqu'au prochain toucher). */
		find: (terms: string[]) => void;
	};
</script>

<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Marker from '@tiptap/extension-highlight';
	import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style';
	import { Placeholder } from '@tiptap/extensions';
	import { findTerms } from '$lib/search';
	import { FONT_SIZES, HIGHLIGHTS, TEXT_COLORS } from '$lib/documents';
	import Icon from './Icon.svelte';

	/**
	 * Éditeur de texte (Tiptap) + barre d'outils EN HAUT de l'écran (sous la barre du document),
	 * toujours visible : sur iPhone, une barre au-dessus du clavier tremblait et passait sous la
	 * barre ▲ ▼ ✓ de Safari. Boutons :
	 * Aa (titre, sous-titre, taille), gras, italique, souligné, surligneur (5 couleurs),
	 * couleur du texte, listes, citation, scan de texte.
	 */
	type Props = {
		content: string;
		/** Lecture seule (copie hors ligne) : pas de barre d'outils ni de clavier */
		locked?: boolean;
		onchange: (html: string) => void;
		onscan: () => void;
		/** L'éditeur est prêt (pour insérer le texte d'un scan). */
		onready?: (api: EditorApi) => void;
		/** Barre du document (retour, « Enregistré », •••), collée en haut avec la barre d'outils. */
		head: Snippet;
		/** Titre du document, entre la barre et le texte. */
		title: Snippet;
	};
	let { content, locked = false, onchange, onscan, onready, head, title }: Props = $props();

	let el: HTMLDivElement | undefined = $state();
	let editor = $state<Editor | null>(null);
	let tick = $state(0);
	let panel = $state<'aa' | 'mark' | 'color' | null>(null);
	let headEl: HTMLDivElement | undefined = $state();
	let dead = false;

	const is = (name: string, attrs?: Record<string, unknown>) => {
		void tick;
		return editor?.isActive(name, attrs) ?? false;
	};
	const attr = (mark: string, key: string) => {
		void tick;
		return editor?.getAttributes(mark)?.[key] as string | undefined;
	};

	onMount(() => {
		const ed = new Editor({
			element: el!,
			content,
			extensions: [
				StarterKit.configure({
					heading: { levels: [2, 3] },
					code: false,
					codeBlock: false,
					horizontalRule: false,
					link: false
				}),
				Marker.configure({ multicolor: true }),
				TextStyle,
				Color,
				FontSize,
				Placeholder.configure({ placeholder: 'Écris ici…' })
			],
			editorProps: {
				attributes: { class: 'prose', 'aria-label': 'Texte du document', spellcheck: 'true' }
			},
			onUpdate: ({ editor: e }) => onchange(e.isEmpty ? '' : e.getHTML()),
			// Mise à jour de la barre (gras actif…) hors du rendu en cours : une transaction peut
			// arriver pendant la fermeture de la page (state_unsafe_mutation)
			onTransaction: () =>
				queueMicrotask(() => {
					if (dead) return;
					tick++;
					reveal();
				})
		});
		editor = ed;
		onready?.({
			insertText: (text) => {
				const paras = text.split(/\n{2,}/).map((p) => ({
					type: 'paragraph',
					content: p ? [{ type: 'text', text: p }] : []
				}));
				ed.chain().focus().insertContent(paras).run();
			},
			setContent: (html) => ed.commands.setContent(html, { emitUpdate: false }),
			focus: () => ed.commands.focus('end'),
			find: (terms) => showWords(ed, terms)
		});
		return () => {
			dead = true;
			ed.destroy();
		};
	});

	$effect(() => {
		editor?.setEditable(!locked, false);
		if (locked) panel = null;
	});

	/**
	 * Clavier ouvert (iPhone) : Safari ne rétrécit pas la page, il la fait glisser sous le clavier
	 * (le texte « remonte ») et on pouvait la faire glisser à la main (tremblement). Tant que le
	 * clavier est là, l'écran de l'app est cloué exactement sur la zone visible (classe kb-open
	 * sur <html>, voir app.css) ; seul le texte défile, et le curseur est ramené en vue seulement
	 * s'il est caché (sous le clavier ou sous la barre).
	 */
	$effect(() => {
		const vv = window.visualViewport;
		if (!vv) return;
		const root = document.documentElement;
		let frame = 0;
		let last = '';
		const apply = () => {
			frame = 0;
			const open = vv.height < window.innerHeight - 80;
			const key = open ? `${Math.round(vv.offsetTop)}/${Math.round(vv.height)}` : '';
			if (key === last) return;
			last = key;
			root.classList.toggle('kb-open', open);
			if (open) {
				root.style.setProperty('--kb-top', `${Math.round(vv.offsetTop)}px`);
				root.style.setProperty('--kb-h', `${Math.round(vv.height)}px`);
				requestAnimationFrame(reveal);
			}
		};
		const update = () => {
			if (!frame) frame = requestAnimationFrame(apply);
		};
		apply();
		vv.addEventListener('resize', update);
		vv.addEventListener('scroll', update);
		return () => {
			cancelAnimationFrame(frame);
			vv.removeEventListener('resize', update);
			vv.removeEventListener('scroll', update);
			root.classList.remove('kb-open');
		};
	});

	/** Ramène le curseur en vue s'il est caché, en faisant défiler le texte (jamais la page). */
	function reveal() {
		if (!editor || dead || !editor.isFocused || !el || !headEl) return;
		const sc = el.closest<HTMLElement>('.content');
		if (!sc) return;
		let c: { top: number; bottom: number };
		try {
			c = editor.view.coordsAtPos(editor.state.selection.head);
		} catch {
			return;
		}
		const bottom = sc.getBoundingClientRect().bottom - 16;
		const top = headEl.getBoundingClientRect().bottom + 8;
		if (c.bottom > bottom) sc.scrollTop += c.bottom - bottom;
		else if (c.top < top) sc.scrollTop -= top - c.top;
	}

	/**
	 * Venu de la recherche : fait défiler jusqu'aux mots et les colore sans toucher au texte
	 * (CSS Custom Highlight ; sans lui, on défile seulement).
	 */
	function showWords(ed: Editor, terms: string[]) {
		const ranges: Range[] = [];
		ed.state.doc.descendants((node, pos) => {
			if (!node.isTextblock) return true;
			const text = node.textBetween(0, node.content.size, '', '\n');
			for (const [a, b] of findTerms(text, terms)) {
				if (ranges.length >= 200) break;
				const from = ed.view.domAtPos(pos + 1 + a, 1);
				const to = ed.view.domAtPos(pos + 1 + b, -1);
				const r = document.createRange();
				r.setStart(from.node, from.offset);
				r.setEnd(to.node, to.offset);
				ranges.push(r);
			}
			return false;
		});
		const sc = el?.closest<HTMLElement>('.content');
		if (!ranges.length || !sc || !headEl) return;
		const top = headEl.getBoundingClientRect().bottom;
		sc.scrollTop += ranges[0].getBoundingClientRect().top - top - 90;
		if (!('highlights' in CSS)) return;
		CSS.highlights.set('trouve', new Highlight(...ranges));
		const clear = () => CSS.highlights.delete('trouve');
		el?.addEventListener('focusin', clear, { once: true });
		ed.on('destroy', clear);
	}

	/** Glisser le doigt sur la barre du haut ne fait pas bouger la page. */
	function noPan(node: HTMLElement) {
		const stop = (e: TouchEvent) => {
			if (e.cancelable) e.preventDefault();
		};
		node.addEventListener('touchmove', stop, { passive: false });
		return { destroy: () => node.removeEventListener('touchmove', stop) };
	}

	const run = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => {
		// Le panneau (titres, couleurs…) reste ouvert pour essayer plusieurs choix ; on le
		// referme en retouchant son bouton
		if (editor) fn(editor.chain().focus()).run();
	};
	const toggle = (p: typeof panel) => (panel = panel === p ? null : p);
	/** Toucher la barre ne fait pas perdre le texte sélectionné ni le clavier. */
	const keep = (e: Event) => e.preventDefault();
</script>

<div
	class="ed-head"
	bind:this={headEl}
	use:noPan
	onmousedown={keep}
	onpointerdown={keep}
	role="toolbar"
	aria-label="Mise en forme"
	tabindex="-1"
>
	{@render head()}
	<div class="toolbar" hidden={locked}>
		<button
			type="button"
			class:on={panel === 'aa'}
			aria-label="Titres et taille"
			onclick={() => toggle('aa')}><Icon name="text-aa" /></button
		>
		<button
			type="button"
			class:on={is('bold')}
			aria-label="Gras"
			onclick={() => run((c) => c.toggleBold())}><Icon name="text-b" /></button
		>
		<button
			type="button"
			class:on={is('italic')}
			aria-label="Italique"
			onclick={() => run((c) => c.toggleItalic())}><Icon name="text-italic" /></button
		>
		<button
			type="button"
			class:on={is('underline')}
			aria-label="Souligné"
			onclick={() => run((c) => c.toggleUnderline())}><Icon name="text-underline" /></button
		>
		<button
			type="button"
			class:on={panel === 'mark' || is('highlight')}
			aria-label="Surligneur"
			onclick={() => toggle('mark')}><Icon name="highlighter" /></button
		>
		<button
			type="button"
			class:on={panel === 'color'}
			aria-label="Couleur du texte"
			onclick={() => toggle('color')}><Icon name="palette" /></button
		>
		<button
			type="button"
			class:on={is('bulletList')}
			aria-label="Liste à puces"
			onclick={() => run((c) => c.toggleBulletList())}><Icon name="list-bullets" /></button
		>
		<button
			type="button"
			class:on={is('orderedList')}
			aria-label="Liste numérotée"
			onclick={() => run((c) => c.toggleOrderedList())}><Icon name="list-numbers" /></button
		>
		<button
			type="button"
			class:on={is('blockquote')}
			aria-label="Citation"
			onclick={() => run((c) => c.toggleBlockquote())}><Icon name="quotes" /></button
		>
		<button type="button" aria-label="Scanner du texte (photo)" onclick={onscan}
			><Icon name="camera" /></button
		>
	</div>
	{#if panel === 'aa'}
		<div class="tb-panel">
			<button
				type="button"
				class:on={is('heading', { level: 2 })}
				onclick={() => run((c) => c.toggleHeading({ level: 2 }))}><b class="p-h2">Titre</b></button
			>
			<button
				type="button"
				class:on={is('heading', { level: 3 })}
				onclick={() => run((c) => c.toggleHeading({ level: 3 }))}
				><b class="p-h3">Sous-titre</b></button
			>
			<button
				type="button"
				class:on={is('paragraph') && !attr('textStyle', 'fontSize')}
				onclick={() => run((c) => c.setParagraph().unsetFontSize())}>Normal</button
			>
			<span class="tb-sep"></span>
			<button
				type="button"
				class:on={attr('textStyle', 'fontSize') === FONT_SIZES.petit}
				onclick={() => run((c) => c.setFontSize(FONT_SIZES.petit))}><small>Petit</small></button
			>
			<button
				type="button"
				class:on={attr('textStyle', 'fontSize') === FONT_SIZES.grand}
				onclick={() => run((c) => c.setFontSize(FONT_SIZES.grand))}
				><span class="p-big">Grand</span></button
			>
		</div>
	{:else if panel === 'mark'}
		<div class="tb-panel">
			{#each HIGHLIGHTS as h (h.value)}
				<button
					type="button"
					class="dot"
					class:on={is('highlight', { color: h.value })}
					aria-label="Surligner en {h.name}"
					style:background={h.value}
					onclick={() => run((c) => c.toggleHighlight({ color: h.value }))}
				></button>
			{/each}
			<button
				type="button"
				class="dot none"
				aria-label="Retirer le surlignage"
				onclick={() => run((c) => c.unsetHighlight())}><Icon name="x" /></button
			>
		</div>
	{:else if panel === 'color'}
		<div class="tb-panel">
			<button
				type="button"
				class="dot normal"
				aria-label="Couleur normale"
				class:on={!attr('textStyle', 'color')}
				onclick={() => run((c) => c.unsetColor())}>A</button
			>
			{#each TEXT_COLORS as t (t.value)}
				<button
					type="button"
					class="dot"
					class:on={attr('textStyle', 'color') === t.value}
					aria-label="Texte en {t.name}"
					style:background={t.value}
					onclick={() => run((c) => c.setColor(t.value))}
				></button>
			{/each}
		</div>
	{/if}
</div>

{@render title()}
<div class="editor" bind:this={el}></div>
