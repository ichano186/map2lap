"""Paint the Touge design's signs, shop fronts and drinks machines: python tools/data/music/touge_signs.py

Writes assets/music/touge_signs.jpg. build_touge.py reads only LAYOUT for its UVs. Every name on it is invented: Kirimi
Pass, its shrine, its filling station and the Tsukimi tofu shop. Needs the Noto CJK fonts, which only the painted
result uses."""
from pathlib import Path

SIZE = 2048
# x, y, width, height in pixels from the top left.
LAYOUT = {
    "drinksa": (0, 0, 512, 900), "drinksb": (512, 0, 512, 900),
    "right": (1024, 0, 256, 256), "left": (1280, 0, 256, 256), "bend": (1536, 0, 256, 256), "limit": (1792, 0, 256, 256),
    "slow": (1024, 256, 256, 256), "shrine": (1280, 256, 256, 512), "oden": (1536, 256, 192, 640), "soba": (1728, 256, 192, 640),
    "plate": (1024, 512, 256, 128), "price": (1024, 640, 256, 384),
    "pass": (0, 900, 1024, 420), "tofu": (0, 1320, 1200, 220), "noren": (0, 1540, 1200, 260),
    "oil": (1280, 900, 768, 256), "works": (1200, 1160, 848, 200), "tyres": (1200, 1360, 848, 200),
    "rest": (1200, 1560, 424, 424), "poster": (1624, 1560, 424, 424), "blank": (0, 1800, 256, 128),
}


def uv(name, u, v):
    """Atlas coordinates of (u, v) in 0..1, v up, on one sign with a pixel's margin. Pure."""
    x, y, w, h = LAYOUT[name]
    return (x+1.5+u*(w-3))/SIZE, 1.-(y+1.5+(1.-v)*(h-3))/SIZE


def paint():
    """The whole sheet as a Pillow image."""
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    folder = "/usr/share/fonts/noto-cjk/"
    rng = np.random.default_rng(1995)
    sheet = Image.new("RGB", (SIZE, SIZE), (120, 118, 112))

    def write(draw, text, at, size, fill, *, serif=False, wide=None, anchor="mm"):
        font = ImageFont.truetype(folder+("NotoSerifCJK-Bold.ttc" if serif else "NotoSansCJK-Bold.ttc"), size)
        if wide and draw.textlength(text, font=font) > wide:
            font = font.font_variant(size=int(size*wide/draw.textlength(text, font=font)))
        draw.text(at, text, font=font, fill=fill, anchor=anchor)

    def upright(draw, text, x, y, size, step, fill, serif=False):
        for k, letter in enumerate(text):
            write(draw, letter, (x, y+k*step), size, fill, serif=serif)

    def panel(name, colour):
        image = Image.new("RGB", LAYOUT[name][2:], colour)
        return image, ImageDraw.Draw(image)

    def done(name, image):
        sheet.paste(image, LAYOUT[name][:2])

    drinks = ((198, 40, 36), (28, 98, 60), (236, 178, 30), (36, 78, 160), (238, 236, 226), (92, 52, 30), (232, 120, 40),
              (120, 180, 214))
    for name, body, brand in (("drinksa", (214, 34, 30), "山の水"), ("drinksb", (236, 238, 240), "月光珈琲")):
        image, draw = panel(name, body)
        draw.rectangle((26, 26, 486, 560), fill=(250, 250, 244))
        for row in range(3):
            y = 46+row*172
            for k in range(8):
                x = 40+k*56
                colour = drinks[rng.integers(len(drinks))]
                can = bool(rng.integers(2)) if row else False
                top = y+(38 if can else 10)
                draw.rounded_rectangle((x+7, top, x+45, y+118), 8, fill=colour)
                draw.rectangle((x+7, top+26, x+45, top+48), fill=(248, 246, 236))
                draw.ellipse((x+17, top+56, x+35, top+74), fill=tuple(255-c for c in colour))
                if not can:
                    draw.rectangle((x+18, top-8, x+34, top+4), fill=(240, 240, 240))
                hot = row == 2 and k < 5
                draw.rectangle((x+2, y+124, x+50, y+142), fill=(206, 30, 26) if hot else (26, 92, 190))
                write(draw, "あたたかい" if hot else "つめたい", (x+26, y+132), 10, (255, 255, 255))
                write(draw, "120", (x+26, y+152), 14, (40, 40, 44))
        ink = (255, 255, 255) if name == "drinksa" else (72, 40, 24)
        write(draw, brand, (170, 640), 76, ink, serif=True, wide=290)
        draw.rounded_rectangle((350, 590, 470, 730), 10, fill=(46, 48, 52))
        draw.rectangle((372, 606, 448, 634), fill=(120, 236, 120))
        write(draw, "10・50・100", (410, 660), 16, (230, 230, 230))
        draw.rectangle((396, 680, 424, 688), fill=(8, 8, 8))
        draw.rounded_rectangle((60, 780, 452, 866), 12, fill=(30, 31, 34))
        draw.rectangle((78, 796, 434, 850), fill=(12, 12, 14))
        done(name, image)

    # Red arrows on white: a bend's marker, one for each hand.
    for name, hand in (("right", 1), ("left", -1)):
        image, draw = panel(name, (238, 238, 232))
        points = [(70, 28), (140, 28), (212, 128), (140, 228), (70, 228), (142, 128)]
        draw.polygon([(x if hand > 0 else 256-x, y) for x, y in points], fill=(196, 22, 22))
        draw.rectangle((4, 4, 251, 251), outline=(196, 22, 22), width=7)
        done(name, image)
    image, draw = panel("bend", (246, 188, 0))
    draw.rectangle((10, 10, 245, 245), outline=(16, 16, 16), width=7)
    draw.line([(196, 196), (128, 128), (150, 84), (84, 68)], fill=(16, 16, 16), width=26, joint="curve")
    draw.polygon([(98, 34), (46, 62), (92, 104)], fill=(16, 16, 16))
    done("bend", image)
    image, draw = panel("limit", (196, 20, 26))
    draw.ellipse((34, 34, 222, 222), fill=(244, 244, 240))
    write(draw, "40", (128, 124), 122, (22, 62, 150))
    done("limit", image)
    image, draw = panel("slow", (196, 20, 26))
    draw.polygon([(14, 24), (242, 24), (128, 226)], fill=(244, 244, 240))
    write(draw, "徐行", (128, 84), 66, (22, 62, 150))
    done("slow", image)

    def wood(name, tone):
        w, h = LAYOUT[name][2:]
        grain = np.repeat(rng.normal(0, 7, (h, 1)), w, 1)+rng.normal(0, 3, (h, w))
        image = Image.fromarray((np.array(tone)+grain[..., None]).clip(0, 255).astype("uint8"))
        return image, ImageDraw.Draw(image)
    image, draw = wood("shrine", (64, 42, 28))
    draw.rectangle((10, 10, 245, 501), outline=(196, 152, 60), width=8)
    upright(draw, "霧見神社", 128, 88, 96, 112, (222, 180, 84), serif=True)
    done("shrine", image)
    for name, text, back in (("oden", "おでん", (186, 26, 24)), ("soba", "手打そば", (24, 44, 96))):
        image, draw = panel(name, back)
        step = 560//len(text)
        upright(draw, text, 96, 40+step//2, 118, step, (246, 242, 230), serif=True)
        done(name, image)
    image, draw = panel("plate", (240, 240, 234))
    write(draw, "霧見 501", (128, 30), 26, (24, 92, 52))
    write(draw, "月 24-68", (128, 82), 58, (24, 92, 52), wide=236)
    done("plate", image)
    image, draw = panel("price", (18, 20, 26))
    for k, (text, price) in enumerate((("レギュラー", "118"), ("ハイオク", "129"), ("軽油", "98"))):
        write(draw, text, (128, 34+k*126), 30, (244, 244, 240))
        write(draw, price, (128, 88+k*126), 66, (255, 176, 40))
    done("price", image)
    image, draw = panel("pass", (18, 66, 150))
    draw.rounded_rectangle((12, 12, 1011, 407), 26, outline=(246, 246, 240), width=8)
    write(draw, "霧見峠", (380, 150), 190, (246, 246, 240))
    write(draw, "KIRIMI PASS", (380, 310), 74, (246, 246, 240))
    write(draw, "標高", (840, 130), 78, (246, 246, 240))
    write(draw, "1084 m", (840, 250), 92, (246, 246, 240), wide=250)
    done("pass", image)
    image, draw = wood("tofu", (206, 178, 132))
    write(draw, "月見豆腐店", (600, 108), 170, (26, 22, 20), serif=True)
    done("tofu", image)
    image, draw = panel("noren", (30, 40, 88))
    for k, letter in enumerate("とうふ"):
        write(draw, letter, (240+k*360, 126), 190, (244, 240, 228), serif=True)
    done("noren", image)
    image, draw = panel("oil", (240, 240, 234))
    draw.rectangle((0, 176, 768, 256), fill=(208, 40, 28))
    draw.polygon([(48, 150), (128, 24), (208, 150)], fill=(22, 84, 60))
    draw.polygon([(100, 68), (128, 24), (156, 68), (128, 82)], fill=(246, 246, 240))
    write(draw, "霧見石油", (486, 92), 118, (22, 84, 60))
    write(draw, "KIRIMI OIL", (384, 214), 56, (246, 246, 240))
    done("oil", image)
    for name, text, back, ink in (("works", "霧見自動車整備", (236, 232, 218), (28, 58, 122)),
                                  ("tyres", "タイヤ・オイル・板金", (24, 60, 132), (244, 206, 52))):
        image, draw = panel(name, back)
        write(draw, text, (424, 98), 118, ink, wide=790)
        done(name, image)
    image, draw = panel("rest", (18, 66, 150))
    draw.rounded_rectangle((10, 10, 413, 413), 20, outline=(246, 246, 240), width=7)
    write(draw, "P", (212, 150), 220, (246, 246, 240))
    write(draw, "展望台", (212, 330), 100, (246, 246, 240))
    done("rest", image)
    image, draw = panel("poster", (14, 18, 44))
    draw.ellipse((230, 40, 380, 190), fill=(246, 232, 176))
    draw.polygon([(0, 424), (0, 300), (130, 180), (250, 300), (330, 240), (424, 330), (424, 424)], fill=(28, 52, 70))
    write(draw, "夏祭り", (150, 366), 84, (246, 240, 226), serif=True)
    done("poster", image)
    image, _ = panel("blank", (236, 234, 226))
    done("blank", image)
    # Weather and road dust.
    dust = rng.normal(0., 1., (64, 64))
    dust = np.asarray(Image.fromarray(dust.astype("f")).resize((SIZE, SIZE), Image.Resampling.BICUBIC))
    values = np.asarray(sheet, "f")*(1.-.035*np.clip(dust, 0., 2.))[..., None]
    return Image.fromarray(values.clip(0, 255).astype("uint8"))


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[3]/"assets/music/touge_signs.jpg"
    paint().save(target, quality=93, subsampling=0)
    print(f"Written {target}")
