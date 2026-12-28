"""Draws the app icons: one happy cherry jelly on custard yellow."""
from PIL import Image, ImageDraw, ImageFilter
S = 1024
im = Image.new('RGB', (S, S), '#ffc93c')
d = ImageDraw.Draw(im)
for y in range(-60, S + 60, 170):
    for x in range(-60, S + 60, 170):
        o = 85 if (y // 170) % 2 else 0
        d.ellipse((x + o, y, x + o + 95, y + 95), fill='#ffbe2c')
d.rounded_rectangle((206, 250, 818, 860), 190, fill='#2b1a3d')
d.rounded_rectangle((206, 212, 818, 822), 190, fill='#2b1a3d')
body = Image.new('RGB', (S, S), '#ff3f58')
b = ImageDraw.Draw(body)
b.ellipse((420, 520, 980, 1000), fill='#ff93a0')
body = body.filter(ImageFilter.GaussianBlur(90))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle((232, 238, 792, 796), 166, fill=255)
im.paste(body, (0, 0), mask)
d = ImageDraw.Draw(im)
d.rounded_rectangle((250, 256, 774, 778), 150, outline='#ff8593', width=20)
d.arc((290, 296, 470, 476), 180, 265, fill='#fff', width=40)
d.ellipse((432, 292, 474, 334), fill='#fff')
for x in (408, 616):
    d.ellipse((x - 42, 450, x + 42, 562), fill='#5c0419')
    d.ellipse((x - 26, 466, x + 12, 504), fill='#fff')
    d.ellipse((x - 100 if x < 512 else x + 28, 576, x - 28 if x < 512 else x + 100, 622), fill='#dc2a48')
d.chord((452, 548, 572, 678), 0, 180, fill='#5c0419')
for n in (180, 192, 512):
    im.resize((n, n), Image.LANCZOS).save(f'site/icons/icon-{n}.png', optimize=True)
