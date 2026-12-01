"""Cut a 4x2 icon sheet into 8 square, padded, transparent icons with a soft branded contact shadow.

usage: python3 scripts/cut_icons.py sheet_transparent.png web/public/brand
The sheet must already have a transparent background (we run BiRefNet v2 on the AI render).
Each cell keeps only its largest connected object, so stray bits of neighbours never leak in.
"""
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

NAMES = ["libreta", "coin", "dollar", "shield", "piggy", "shop", "gavel", "chart"]
SIZE = 512
SHADOW = (42, 22, 0)  # warm ink, matches --hero-ink


def largest_component(alpha: Image.Image) -> Image.Image:
    small = alpha.resize((alpha.width // 4, alpha.height // 4))
    w, h = small.size
    a = small.load()
    seen = [[False] * h for _ in range(w)]
    best: list[tuple[int, int]] = []
    for sx in range(w):
        for sy in range(h):
            if seen[sx][sy] or a[sx, sy] < 40:
                continue
            comp, q = [], deque([(sx, sy)])
            seen[sx][sy] = True
            while q:
                x, y = q.popleft()
                comp.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[nx][ny] and a[nx, ny] >= 40:
                        seen[nx][ny] = True
                        q.append((nx, ny))
            if len(comp) > len(best):
                best = comp
    mask = Image.new("L", (w, h), 0)
    m = mask.load()
    for x, y in best:
        m[x, y] = 255
    mask = mask.filter(ImageFilter.MaxFilter(5)).resize(alpha.size)
    return mask


def icon(cell: Image.Image) -> Image.Image:
    cell = cell.convert("RGBA")
    alpha = cell.getchannel("A")
    keep = largest_component(alpha)
    alpha = Image.composite(alpha, Image.new("L", alpha.size, 0), keep)
    cell.putalpha(alpha)
    obj = cell.crop(alpha.point(lambda v: 255 if v > 20 else 0).getbbox())

    side = int(max(obj.size) * 1.22)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    ox, oy = (side - obj.width) // 2, int((side - obj.height) * 0.42)
    # soft contact shadow: blurred ellipse under the object
    sh = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    d = ImageDraw.Draw(sh)
    cx, by = side // 2, oy + obj.height
    rw, rh = int(obj.width * 0.42), max(6, int(obj.height * 0.06))
    d.ellipse((cx - rw, by - rh, cx + rw, by + rh), fill=SHADOW + (80,))
    sh = sh.filter(ImageFilter.GaussianBlur(side * 0.025))
    canvas.alpha_composite(sh)
    canvas.alpha_composite(obj, (ox, oy))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS)


def main(src: str, dst: str):
    sheet = Image.open(src)
    W, H = sheet.size
    Path(dst).mkdir(parents=True, exist_ok=True)
    cw, ch = W // 4, H // 2
    for i, name in enumerate(NAMES):
        col, row = i % 4, i // 4
        out = icon(sheet.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)))
        out.save(Path(dst) / f"{name}.png", optimize=True)
        print("ok", name)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
