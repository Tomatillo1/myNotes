<script lang="ts" module>
	export type EditorApi = {
		insertText: (text: string) => void;
		setContent: (html: string) => void;
		focus: () => void;
	};
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Highlight from '@tiptap/extension-highlight';
	import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style';
	import { Placeholder } from '@tiptap/extensions';
	import { FONT_SIZES, HIGHLIGHTS, TEXT_COLORS } from '$lib/documents';
	import Icon from './Icon.svelte';

	/**
	 * Éditeur de texte (Tiptap) + barre d'outils collée au-dessus du clavier :
	 * Aa (titre, sous-titre, taille), gras, italique, souligné, surligneur (5 couleurs),
	 * couleur du texte, listes, citation, scan de texte.
	 */
	type Props = {
		content: string;
		onchange: (html: string) => void;
		onscan: () => void;
		/** L'éditeur est prêt (pour insérer le texte d'un scan). */
		onready?: (api: EditorApi) => void;
	};
	let { content, onchange, onscan, onready }: Props = $props();

	let el: HTMLDivElement | undefined = $state();
	let editor = $state<Editor | null>(null);
	let tick = $state(0);
	let panel = $state<'aa' | 'mark' | 'color' | null>(null);
	let focused = $state(false);
	let kb = $state(0);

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
				Highlight.configure({ multicolor: true }),
				TextStyle,
				Color,
				FontSize,
				Placeholder.configure({ placeholder: 'Écris ici…' })
			],
			editorProps: {
				attributes: { class: 'prose', 'aria-label': 'Texte du document', spellcheck: 'true' }
			},
			onUpdate: ({ editor: e }) => onchange(e.isEmpty ? '' : e.getHTML()),
			onTransaction: () => {
				tick++;
				keepCaretVisible();
			},
			onFocus: () => (focused = true),
			onBlur: () => {
				focused = false;
				panel = null;
			}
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
			focus: () => ed.commands.focus('end')
		});
		return () => ed.destroy();
	});

	// Barre d'outils au-dessus du clavier (Safari ne réduit pas la page : on suit la zone visible).
	// Mise à jour au plus une fois par image et seulement si la valeur change.
	$effect(() => {
		const vv = window.visualViewport;
		if (!vv) return;
		let frame = 0;
		let last = -1;
		const apply = () => {
			frame = 0;
			const v = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
			if (Math.abs(v - last) > 1) kb = last = v;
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
		};
	});

	/** Le curseur ne doit pas finir caché sous la barre d'outils. */
	function keepCaretVisible() {
		if (!editor?.isFocused) return;
		requestAnimationFrame(() => {
			if (!editor) return;
			const vv = window.visualViewport;
			const bottom = (vv ? vv.offsetTop + vv.height : innerHeight) - 64;
			try {
				const c = editor.view.coordsAtPos(editor.state.selection.head);
				if (c.bottom > bottom) window.scrollBy({ top: c.bottom - bottom + 8 });
			} catch {
				/* position hors du document : rien à faire */
			}
		});
	}

	const run = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => {
		if (editor) fn(editor.chain().focus()).run();
		// Un choix fait dans un panneau (titre, couleur…) le referme
		panel = null;
	};
	const toggle = (p: typeof panel) => (panel = panel === p ? null : p);
	/** Garde le clavier ouvert quand on touche la barre. */
	const keep = (e: Event) => e.preventDefault();
</script>

<div class="editor" bind:this={el}></div>

<div
	class="tb-wrap"
	class:kb={kb > 0}
	style:bottom={kb ? `${kb}px` : undefined}
	onmousedown={keep}
	role="toolbar"
	aria-label="Mise en forme"
	tabindex="-1"
>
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
	<div class="toolbar" class:show={focused || !!panel}>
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
</div>
