# Génère src/lib/components/IconSprite.svelte à partir des icônes Phosphor (regular + fill)
import re
from pathlib import Path

SRC = Path('/home/thomas/mynotes/phcore/package/assets')  # npm pack @phosphor-icons/core@2
OUT = Path(__file__).resolve().parent.parent / 'src/lib/components/IconSprite.svelte'

# nom dans l'app -> nom Phosphor
ICONS = {
    'back': 'caret-left', 'chev': 'caret-right', 'down': 'caret-down', 'check': 'check', 'x': 'x',
    'search': 'magnifying-glass', 'eye': 'eye', 'mail': 'envelope-simple', 'lock': 'lock-simple',
    'user': 'user', 'user-circle': 'user-circle', 'camera': 'camera', 'logout': 'sign-out',
    'trash': 'trash', 'wifi-off': 'wifi-slash', 'edit': 'pencil-simple', 'gear': 'gear-six',
    'plus': 'plus', 'folder': 'folder-simple', 'check-circle': 'check-circle', 'x-circle': 'x-circle',
    'grid': 'squares-four', 'list': 'list', 'warning': 'warning', 'dots': 'dots-three',
    'dots-v': 'dots-three-vertical', 'undo': 'arrow-counter-clockwise', 'image': 'image',
    'minus': 'minus', 'upload': 'upload-simple', 'clock': 'clock', 'sun': 'sun', 'moon': 'moon',
    'key': 'key', 'copy': 'copy', 'notebook': 'notebook', 'tag': 'tag', 'sort': 'sort-ascending',
    'arrows-out': 'arrows-out', 'move': 'arrows-out-cardinal', 'crosshair': 'crosshair',
    'palette': 'palette', 'line-segments': 'line-segments', 'map-pin': 'map-pin',
    'list-bullets': 'list-bullets', 'list-numbers': 'list-numbers', 'quotes': 'quotes',
    'highlighter': 'highlighter', 'text-aa': 'text-aa', 'text-b': 'text-b', 'text-italic': 'text-italic',
    'text-underline': 'text-underline', 'folder-move': 'folder-simple-dashed',
    # Types de document (couleur par type)
    'doc-texte': 'text-aa', 'doc-image': 'image', 'doc-arbre': 'tree-structure', 'doc-relations': 'graph',
    'doc-carte': 'map-trifold',
}
# Icônes des dossiers (préfixe f-)
FOLDER = {
    'book': 'book', 'book-open': 'book-open', 'books': 'books', 'crown': 'crown', 'crown-simple': 'crown-simple',
    'sword': 'sword', 'globe': 'globe-hemisphere-west', 'scroll': 'scroll', 'castle': 'castle-turret',
    'feather': 'feather', 'flag': 'flag', 'anchor': 'anchor', 'leaf': 'leaf', 'bank': 'bank',
    'compass': 'compass', 'shield': 'shield', 'church': 'church', 'mountains': 'mountains',
    'airplane': 'airplane-tilt', 'planet': 'planet', 'flask': 'flask', 'brain': 'brain',
    'lightbulb': 'lightbulb', 'palette': 'palette', 'music': 'music-notes', 'film': 'film-strip',
    'graduation': 'graduation-cap', 'heart': 'heart', 'star': 'star', 'tree': 'tree',
    'flower': 'flower', 'house': 'house', 'briefcase': 'briefcase', 'coffee': 'coffee',
    'cooking': 'cooking-pot', 'gift': 'gift',
}
ICONS.update({f'f-{k}': v for k, v in FOLDER.items()})
FILL = {'check-circle', 'map-pin', 'user-circle', 'warning', 'x-circle'}


def inner(kind, name):
    svg = (SRC / kind / (name + ('-fill' if kind == 'fill' else '') + '.svg')).read_text()
    return re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)


symbols = []
for key, ph in sorted(ICONS.items()):
    symbols.append(f'\t<symbol id="i-{key}" viewBox="0 0 256 256">{inner("regular", ph)}</symbol>')
    if key in FILL:
        symbols.append(f'\t<symbol id="i-{key}-fill" viewBox="0 0 256 256">{inner("fill", ph)}</symbol>')

OUT.write_text('<!-- Icônes Phosphor (MIT) — généré par scripts/icons, ne pas modifier à la main -->\n'
               '<svg class="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">\n'
               + '\n'.join(symbols) + '\n</svg>\n')
print(len(symbols), 'symboles')
