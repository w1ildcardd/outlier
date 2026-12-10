"""Slice a 2x2 ChatGPT character sheet (transparent PNG) into trimmed pose PNGs.

usage: python -I tools/slice_sheet.py <sheet.png> <out_dir> name1 name2 name3 name4
Poses are read left-to-right, top-to-bottom. Each is trimmed to its alpha bounds, padded,
placed on a shared square canvas (bottom-aligned so feet line up) and saved as WebP + PNG.
"""
import sys
from pathlib import Path
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
names = sys.argv[3:7]
out.mkdir(parents=True, exist_ok=True)
sheet = Image.open(src).convert("RGBA")
w, h = sheet.size
cells = []
for r in range(2):
    for c in range(2):
        cell = sheet.crop((c * w // 2, r * h // 2, (c + 1) * w // 2, (r + 1) * h // 2))
        # drop near-transparent fringe noise before trimming
        a = cell.getchannel("A").point(lambda v: 0 if v < 12 else v)
        cell.putalpha(a)
        box = a.getbbox()
        cells.append(cell.crop(box))
side = max(max(c.width, c.height) for c in cells) + 16
for name, cell in zip(names, cells):
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(cell, ((side - cell.width) // 2, side - cell.height - 8), cell)
    canvas = canvas.resize((512, 512), Image.LANCZOS)
    canvas.save(out / f"{name}.webp", quality=90, method=6)
    print(name, cell.size, "->", (out / f"{name}.webp").stat().st_size // 1024, "KB")
