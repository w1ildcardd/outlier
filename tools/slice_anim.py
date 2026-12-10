"""Turn a ChatGPT animation sheet (frames in a grid, transparent or flat background) into one
horizontal frame strip for the game, with the feet locked so the character never jitters.

usage: python -I tools/slice_anim.py <sheet.png> <out.webp> <cols> <rows> [frames] [--green | --key] [--scale 1.15]
  frames  how many cells to use (reading order), default cols*rows
  --key   the sheet has a flat background: key it out by the corner colour

Each cell is cut, cleaned (alpha fringe), then placed on a shared cell canvas so that
  - the lowest opaque row (the feet) sits on the same baseline in every frame, and
  - the horizontal centre of the feet region (bottom 12% of the figure) is the same in every frame.
Arms, staff and robes are free to move; only the stance is pinned. Prints the strip size.
"""
import sys
from pathlib import Path
from PIL import Image, ImageChops

SCALE = 1.0
if '--scale' in sys.argv:  # ChatGPT draws some sheets smaller; enlarge the figure to match the idle
    SCALE = float(sys.argv[sys.argv.index('--scale') + 1])
    del sys.argv[sys.argv.index('--scale'):sys.argv.index('--scale') + 2]
args = [a for a in sys.argv[1:] if not a.startswith('--')]
key = '--key' in sys.argv
src, out = Path(args[0]), Path(args[1])
cols, rows = int(args[2]), int(args[3])
n = int(args[4]) if len(args) > 4 else cols * rows
FRAME_H = 512

sheet = Image.open(src).convert('RGBA')
if '--green' in sys.argv:
    # chroma key: a pixel is background by how much green beats red and blue; edges get de-spilled
    import numpy as np
    from PIL import ImageFilter
    px = np.asarray(sheet.convert('RGB')).astype(np.float32)
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1 - (spill - 40) / 60, 0, 1)  # spill <= 40 keeps, >= 100 drops
    px[..., 1] = np.where(spill > 0, np.maximum(r, b) + np.minimum(spill, 0) , g)  # despill
    out_rgb = Image.fromarray(px.clip(0, 255).astype(np.uint8))
    a = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    sheet = out_rgb.convert('RGBA')
    sheet.putalpha(a)
elif key:
    # flood-fill the flat background from the sheet's border (and the cell borders), so light
    # parts inside the figure (a white beard) are never keyed out
    from PIL import ImageDraw, ImageFilter
    rgb = sheet.convert('RGB')
    W, H = rgb.size
    MARK = (255, 0, 255)
    seeds = [(x, y) for x in range(0, W, 24) for y in (1, H - 2)] + [(x, y) for y in range(0, H, 24) for x in (1, W - 2)]
    for s in seeds:
        if rgb.getpixel(s) != MARK:
            ImageDraw.floodfill(rgb, s, MARK, thresh=34)
    m = Image.eval(ImageChops.difference(rgb, Image.new('RGB', rgb.size, MARK)).convert('L'), lambda v: 255 if v > 8 else 0)
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    sheet = sheet.convert('RGB').convert('RGBA')
    sheet.putalpha(m)
w, h = sheet.size
cw, ch = w // cols, h // rows
frames = []
for i in range(n):
    r, c = divmod(i, cols)
    cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
    a = cell.getchannel('A').point(lambda v: 0 if v < 16 else v)
    cell.putalpha(a)
    if SCALE != 1.0:
        cell = cell.resize((round(cw * SCALE), round(ch * SCALE)), Image.LANCZOS)
        a = cell.getchannel('A')
    box = a.getbbox()
    if not box:
        raise SystemExit(f'frame {i} is empty')
    fig_h = box[3] - box[1]
    feet = a.crop((0, box[3] - max(8, fig_h * 12 // 100), cell.width, box[3])).getbbox()
    foot_x = (feet[0] + feet[2]) / 2
    frames.append((cell, box, foot_x))

# shared canvas: every frame's feet go to (anchor_x, baseline)
left = max(fx - b[0] for _, b, fx in frames)
right = max(b[2] - fx for _, b, fx in frames)
up = max(b[3] - b[1] for _, b, _ in frames)
pad = 10
# the frame height is fixed from the sheet's cell height (not the tallest pose), so every animation made from
# same-size sheets keeps the same scale: Oddo doesn't shrink when he raises his staff
HEADROOM = 1.2  # every strip is 1.2 cell heights tall (the game draws the sprite 120% tall)
fw, fh = int(left + right) + 2 * pad, round(ch * HEADROOM)
side_w = max(fw, int(fh * 0.75))  # keep a 3:4 cell at least
ax = (side_w - (left + right)) / 2 + left
strip = Image.new('RGBA', (side_w * n, fh), (0, 0, 0, 0))
for i, (cell, box, fx) in enumerate(frames):
    piece = cell.crop(box)
    x = int(round(i * side_w + ax - (fx - box[0])))
    y = fh - pad - (box[3] - box[1])
    strip.paste(piece, (x, y), piece)
scale = FRAME_H / fh
strip = strip.resize((max(1, round(strip.width * scale)), FRAME_H), Image.LANCZOS)
out.parent.mkdir(parents=True, exist_ok=True)
strip.save(out, quality=86, method=6)
print(f'{out.name}: {n} frames, frame {round(side_w * scale)}x{FRAME_H}, {out.stat().st_size // 1024} KB')
