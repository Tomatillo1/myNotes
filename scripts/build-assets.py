# Génère les icônes et écrans de démarrage iOS de myNotes (HTML -> PNG avec Chromium headless).
# Sur le VPS de Thomas : chrome-local.sh (voir ~/.local/bin). Usage : python3 scripts/build-assets.py
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = ROOT / 'scripts' / '.assets-tmp'
TMP.mkdir(exist_ok=True)
FONT = (ROOT / 'static/fonts/InstrumentSerif-Regular.woff2').as_uri()


def mark(size: float) -> str:
    """Une page blanche à lignes bleu encre avec un ruban rose, sur fond bleu encre (carré de `size` px)."""
    u = size / 100
    lines = ''.join(
        f'<div style="height:{3.4 * u}px;width:{w}%;border-radius:{1.7 * u}px;background:#1F3A5F"></div>'
        for w in (66, 100, 82, 60))
    return f'''<div style="position:relative;width:{100 * u}px;height:{100 * u}px;border-radius:{22 * u}px;background:#1F3A5F;display:grid;place-items:center">
      <div style="position:relative;width:{50 * u}px;height:{62 * u}px;border-radius:{5 * u}px;background:#FFFFFF;display:flex;flex-direction:column;justify-content:center;gap:{7 * u}px;padding:0 {8 * u}px;box-sizing:border-box">
        {lines}
        <div style="position:absolute;top:{-1 * u}px;right:{7 * u}px;width:{8 * u}px;height:{19 * u}px;background:#A5506A;clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)"></div>
      </div></div>'''


def shot(html: str, w: int, h: int, out: Path):
    f = TMP / 'page.html'
    f.write_text(f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:ISerif;src:url({FONT})}}
html,body{{margin:0;width:{w}px;height:{h}px;overflow:hidden;background:#FFFFFF}}
</style></head><body>{html}</body></html>''')
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['chrome-local.sh', f'--screenshot={out}', f'--window-size={w},{h}', '--force-device-scale-factor=1',
                    '--virtual-time-budget=2000', f.as_uri()], capture_output=True, timeout=60)
    assert out.exists(), out


def icon(size: int, out: Path, pad=1.0, full=True):
    """Icône d'appli : fond bleu encre sur tout le carré (iOS et Android arrondissent eux-mêmes)."""
    m = mark(size * pad)
    if full:
        m = m.replace(f'border-radius:{22 * size * pad / 100}px;', '', 1)
    shot(f'<div style="width:{size}px;height:{size}px;display:grid;place-items:center;background:#1F3A5F">{m}</div>', size, size, out)


icon(512, ROOT / 'static/icons/icon-512.png')
icon(192, ROOT / 'static/icons/icon-192.png')
icon(180, ROOT / 'static/icons/apple-touch-icon.png')
icon(512, ROOT / 'static/icons/maskable-512.png', pad=0.8)  # zone sûre des icônes masquables
icon(48, ROOT / 'static/favicon.png')

app_html = (ROOT / 'src/app.html').read_text()
for name in sorted(set(re.findall(r'/splash/([^"]+)\.png', app_html))):
    m = re.match(r'(\d+)x(\d+)@(\d)x', name)
    w, h, k = (int(x) for x in m.groups())
    W, H = w * k, h * k
    short = min(W, H)
    html = f'''<div style="width:{W}px;height:{H}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{short * 0.05}px">
      {mark(short * 0.26)}
      <div style="font:400 {short * 0.1}px ISerif;color:#161A20">myNotes</div></div>'''
    shot(html, W, H, ROOT / f'static/splash/{name}.png')
    print(name)
for f in TMP.iterdir():
    f.unlink()
TMP.rmdir()
