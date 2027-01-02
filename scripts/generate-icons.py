"""Rebuild the simple geometric application icon without external artwork/fonts."""

from pathlib import Path

from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / "frontend" / "public" / "icons"
root.mkdir(parents=True, exist_ok=True)
canvas = Image.new("RGB", (1024, 1024), "#206b53")
draw = ImageDraw.Draw(canvas)
# The entire mark stays inside the central maskable safe circle.
draw.rounded_rectangle((272, 270, 370, 750), radius=24, fill="#f2f7f4")
draw.rounded_rectangle((320, 270, 650, 365), radius=24, fill="#f2f7f4")
draw.rounded_rectangle((320, 465, 565, 555), radius=24, fill="#f2f7f4")
draw.ellipse((615, 570, 770, 725), fill="#b6e5bc")
for size in (192, 512):
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(root / f"app-{size}.png")
canvas.resize((512, 512), Image.Resampling.LANCZOS).save(root / "maskable-512.png")
