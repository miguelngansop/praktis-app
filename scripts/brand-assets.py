"""Génère l'icône et les images de splash de Praktis depuis la marque (5 barres de voix).

    python3 scripts/brand-assets.py

Même géométrie que le favicon du site (praktis-waitlist/public/favicon.svg, viewBox 32) :
barres x = 6.5, 10.8, 15.1, 19.4, 23.7 ; largeur 2.6 ; hauteurs 6, 13, 20, 11, 6 ; centre y = 16.
Dessin en 4× puis réduction (anticrénelage). Nécessite Pillow.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent / 'assets'
SS = 4  # suréchantillonnage
GRADIENT = ((0x9A, 0x7D, 0xF8), (0x5F, 0x44, 0xC4))  # lavande → violet, comme le site
INDIGO = (0x2A, 0x1A, 0x66)
BARS = [(6.5, 6), (10.8, 13), (15.1, 20), (19.4, 11), (23.7, 6)]
BAR_W = 2.6
CENTER_Y = 16


def gradient(size: int) -> Image.Image:
    """Dégradé diagonal haut-gauche → bas-droite, avec un halo clair en haut à gauche."""
    img = Image.new('RGB', (size, size))
    px = img.load()
    (r1, g1, b1), (r2, g2, b2) = GRADIENT
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = (
                round(r1 + (r2 - r1) * t),
                round(g1 + (g2 - g1) * t),
                round(b1 + (b2 - b1) * t),
            )
    return img


def bars(size: int, color, scale: float = 1.0, canvas: int | None = None) -> Image.Image:
    """Les cinq barres, centrées sur un canevas transparent (par défaut carré de `size`)."""
    canvas = canvas or size
    big = Image.new('RGBA', (canvas * SS, canvas * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    unit = size * SS / 32 * scale
    ox = (canvas * SS - size * SS * scale) / 2
    oy = ox
    for x, h in BARS:
        x0 = ox + x * unit
        y0 = oy + (CENTER_Y - h / 2) * unit
        d.rounded_rectangle(
            [x0, y0, x0 + BAR_W * unit, y0 + h * unit], radius=BAR_W * unit / 2, fill=color
        )
    return big.resize((canvas, canvas), Image.LANCZOS)


def rounded_mask(size: int, radius: int) -> Image.Image:
    m = Image.new('L', (size * SS, size * SS), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size * SS - 1, size * SS - 1], radius * SS, fill=255)
    return m.resize((size, size), Image.LANCZOS)


def main() -> None:
    ROOT.mkdir(exist_ok=True)
    white = (255, 255, 255, 255)

    # iOS : carré plein, l'OS arrondit les coins.
    icon = gradient(1024).convert('RGBA')
    icon.alpha_composite(bars(1024, white))
    icon.convert('RGB').save(ROOT / 'icon.png')

    # Splash (expo-splash-screen, resizeMode contain) : les barres seules, blanches, sur transparent.
    bars(1024, white).save(ROOT / 'splash-icon.png')

    # Android adaptatif : premier plan dans la zone sûre (66 % du centre), fond en dégradé,
    # monochrome = alpha seule.
    bars(1024, white, scale=0.92).save(ROOT / 'android-icon-foreground.png')
    gradient(1024).save(ROOT / 'android-icon-background.png')
    bars(1024, white, scale=0.92).save(ROOT / 'android-icon-monochrome.png')

    # Favicon web : coins arrondis.
    fav = gradient(64).convert('RGBA')
    fav.alpha_composite(bars(64, white))
    fav.putalpha(rounded_mask(64, 16))
    fav.resize((48, 48), Image.LANCZOS).save(ROOT / 'favicon.png')
    print('ok', sorted(p.name for p in ROOT.iterdir()))


if __name__ == '__main__':
    main()
