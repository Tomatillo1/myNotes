<script lang="ts" module>
	export type EditorApi = {
		insertText: (text: string) => void;
		setContent: (html: string) => void;
		focus: () => void;
	};
</script>

<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Highlight from '@tiptap/extension-highlight';
	import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style';
	import { Placeholder } from '@tiptap/extensions';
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
		onchange: (html: string) => void;
		onscan: () => void;
		/** L'éditeur est prêt (pour insérer le texte d'un scan). */
		onready?: (api: EditorApi) => void;
		/** Barre du document (retour, « Enregistré », •••), collée en haut avec la barre d'outils. */
		head: Snippet;
		/** Titre du document, entre la barre et le texte. */
		title: Snippet;
	};
	let { content, onchange, onscan, onready, head, title }: Props = $props();

	let el: HTMLDivElement | undefined = $state();
	let editor = $state<Editor | null>(null);
	let tick = $state(0);
	let panel = $state<'aa' | 'mark' | 'color' | null>(null);
	let shift = $state(0);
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
			// Mise à jour de la barre (gras actif…) hors du rendu en cours : une transaction peut
			// arriver pendant la fermeture de la page (state_unsafe_mutation)
			onTransaction: () =>
				queueMicrotask(() => {
					if (!dead) tick++;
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
			focus: () => ed.commands.focus('end')
		});
		return () => {
			dead = true;
			ed.destroy();
		};
	});

	// Clavier ouvert : Safari décale la zone visible vers le bas de la page (pageTop). La barre,
	// collée en haut, est décalée d'autant pour rester en haut de ce qu'on voit. Une mise à jour
	// par image au plus, seulement si la valeur change (pas de va-et-vient avec Safari).
	$effect(() => {
		const vv = window.visualViewport;
		if (!vv) return;
		let frame = 0;
		let last = -1;
		const apply = () => {
			frame = 0;
			const v = Math.max(0, Math.round(vv.pageTop));
			if (Math.abs(v - last) > 1) shift = last = v;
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
	style:transform={shift ? `translateY(${shift}px)` : undefined}
	onmousedown={keep}
	onpointerdown={keep}
	role="toolbar"
	aria-label="Mise en forme"
	tabindex="-1"
>
	{@render head()}
	<div class="toolbar">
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
