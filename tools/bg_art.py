"""Copy ChatGPT background PNGs into the game: assets/art/bg/<id>.png (source) and
public/art/bg/<id>.webp (game, 1600 px wide, ~q82).

usage: python -I tools/bg_art.py <png> <id> [<png> <id> ...]
ids: sky surface bedrock cavern crystal magma core
"""
import shutil
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
pairs = list(zip(sys.argv[1::2], sys.argv[2::2]))
for png, name in pairs:
    src = Path(png)
    (root / 'assets/art/bg').mkdir(parents=True, exist_ok=True)
    (root / 'public/art/bg').mkdir(parents=True, exist_ok=True)
    shutil.copy(src, root / 'assets/art/bg' / f'{name}.png')
    im = Image.open(src).convert('RGB')
    if im.width > 1600:
        im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
    out = root / 'public/art/bg' / f'{name}.webp'
    im.save(out, quality=82, method=6)
    print(f'{name}: {im.size[0]}x{im.size[1]} {out.stat().st_size // 1024} KB')
