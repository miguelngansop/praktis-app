#!/usr/bin/env python3
"""Planche contact des captures E2E : sheet.py <dossier> <sortie.png> [motif] [colonnes]."""
import glob, os, sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
pat = sys.argv[3] if len(sys.argv) > 3 else '*.png'
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 5
files = sorted(glob.glob(os.path.join(src, pat)))
w, h = 300, 652
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * (h + 22)), 'white')
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((w, h))
    x, y = (i % cols) * w, (i // cols) * (h + 22)
    sheet.paste(im, (x, y + 22))
    d.text((x + 4, y + 4), os.path.basename(f)[:40], fill='black')
sheet.save(out)
print(len(files), 'captures')
