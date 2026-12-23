"""Paint the Grand Prix design's metre boards, team fronts, hoardings and screens: python tools/data/music/grandprix_signs.py

Writes assets/music/grandprix_signs.jpg. build_grandprix.py reads only LAYOUT, uv and TEAMS. Every team and sponsor on it
is invented."""
from pathlib import Path
import sys

SIZE = 2048
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT/"src"))
from track.songgpcolours import TEAMS  # noqa: E402

# Text, ground and ink of the hoardings, each eight times as long as high.
SPONSORS = (("MAP2LAP", (18, 22, 30), (248, 200, 40)), ("OKTARIS  TYRES", (240, 196, 24), (24, 24, 28)),
            ("KRONVIK  CHRONOGRAPHS", (14, 74, 52), (238, 232, 212)), ("PERLUNA", (226, 238, 246), (20, 92, 170)),
            ("TRAVOLO  AIR", (190, 26, 34), (246, 246, 244)), ("FULGORA  OIL", (30, 60, 140), (246, 246, 244)),
            ("LUMBRA", (244, 244, 240), (206, 40, 90)), ("HEXAVOLT", (36, 36, 42), (90, 214, 140)))
BOARDS = (200, 150, 100, 50)
CORNERS = 16

# x, y, width, height in pixels from the top left.
LAYOUT = {
    **{f"b{metres}": (240*k, 0, 240, 320) for k, metres in enumerate(BOARDS)},
    "timing": (960, 0, 544, 320), "map": (1504, 0, 544, 320),
    **{f"team{k}": (1024*(k % 2), 320+128*(k//2), 1024, 128) for k in range(10)},
    **{f"ad{k}": (1024*(k % 2), 960+128*(k//2), 1024, 128) for k in range(8)},
    **{f"c{k+1}": (128*k, 1472, 128, 128) for k in range(CORNERS)},
    "control": (0, 1600, 1024, 128), "lounge": (1024, 1600, 1024, 128),
    "pitboard": (0, 1728, 240, 320), "chequer": (256, 1728, 512, 256), "limit": (768, 1728, 256, 256),
    "stand": (1024, 1728, 1024, 128), "marshal": (1024, 1856, 192, 192), "exit": (1216, 1856, 512, 128),
}


def uv(name, u, v):
    """Atlas coordinates of (u, v) in 0..1, v up, on one sign with a pixel's margin. Pure."""
    x, y, w, h = LAYOUT[name]
    return (x+1.5+u*(w-3))/SIZE, 1.-(y+1.5+(1.-v)*(h-3))/SIZE


def paint():
    """The whole sheet as a Pillow image."""
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    rng = np.random.default_rng(1950)
    sheet = Image.new("RGB", (SIZE, SIZE), (120, 120, 120))

    def write(draw, text, at, size, fill, wide=None, face="ArchivoBlack-Regular", anchor="mm"):
        font = ImageFont.truetype(str(ROOT/"assets/fonts"/(face+".ttf")), size)
        if wide and draw.textlength(text, font=font) > wide:
            font = font.font_variant(size=int(size*wide/draw.textlength(text, font=font)))
        draw.text(at, text, font=font, fill=fill, anchor=anchor)

    def panel(name, colour):
        image = Image.new("RGB", LAYOUT[name][2:], colour)
        return image, ImageDraw.Draw(image)

    def done(name, image):
        sheet.paste(image, LAYOUT[name][:2])

    black, white = (18, 18, 20), (240, 240, 236)
    for metres in BOARDS:
        image, draw = panel(f"b{metres}", white)
        draw.rectangle((0, 0, 239, 319), outline=black, width=10)
        write(draw, str(metres), (120, 122), 150, black, 204)
        # One bar for every fifty metres left, readable before the number is.
        count = metres//50
        for k in range(count):
            y = 292-22*k
            draw.rectangle((34, y-12, 205, y), fill=(204, 30, 30))
        done(f"b{metres}", image)
    for k, (name, ground, ink) in enumerate(TEAMS):
        image, draw = panel(f"team{k}", ground)
        draw.polygon([(0, 128), (0, 0), (150, 0), (86, 128)], fill=ink)
        draw.polygon([(172, 0), (196, 0), (132, 128), (108, 128)], fill=ink)
        write(draw, name, (560, 62), 92, ink, 640)
        for x, number in ((930, 2*k+2), (52, 2*k+1)):
            write(draw, str(number), (x, 62), 84, ink if x > 500 else ground, 90)
        done(f"team{k}", image)
    for k, (text, ground, ink) in enumerate(SPONSORS):
        image, draw = panel(f"ad{k}", ground)
        write(draw, text, (512, 62), 98, ink, 900)
        done(f"ad{k}", image)
    for k in range(CORNERS):
        image, draw = panel(f"c{k+1}", (24, 66, 160))
        draw.rectangle((0, 0, 127, 127), outline=white, width=6)
        write(draw, str(k+1), (64, 62), 84, white, 96)
        done(f"c{k+1}", image)
    for name, text, ground, ink in (("control", "RACE  CONTROL", (26, 30, 38), white), ("lounge", "VIP  LOUNGE", (30, 30, 34), (214, 178, 90)),
                                    ("stand", "GRANDSTAND", (28, 46, 92), white), ("exit", "PIT  EXIT", (20, 110, 60), white)):
        image, draw = panel(name, ground)
        write(draw, text, (image.width/2, 62), 92, ink, image.width*.86)
        done(name, image)
    # The leaderboard and the lap chart on the crews' and race control's screens.
    image, draw = panel("timing", (8, 12, 20))
    draw.rectangle((0, 0, 543, 30), fill=(150, 22, 28))
    write(draw, "LIVE TIMING", (12, 16), 22, white, face="LiberationSans-Bold", anchor="lm")
    for row in range(10):
        y = 46+row*27
        name, ground, _ = TEAMS[(row*7+2) % 10]
        draw.rectangle((10, y-10, 18, y+11), fill=ground)
        write(draw, f"{row+1:2d}  {name[:3]}", (28, y), 21, white, face="LiberationSans-Bold", anchor="lm")
        for column in range(4):
            colour = ((214, 200, 40), (60, 200, 90), (190, 80, 220), (210, 214, 220))[rng.integers(4)]
            write(draw, f"{rng.uniform(22., 39.):.3f}", (178+column*92, y), 20, colour, face="LiberationSans-Bold", anchor="lm")
    done("timing", image)
    image, draw = panel("map", (8, 16, 24))
    t = np.linspace(0., 2*np.pi, 160)
    x = 272+190*np.cos(t)+34*np.cos(3*t+.6)
    y = 164+96*np.sin(t)+26*np.sin(2*t+1.)+14*np.cos(4*t)
    draw.line(list(zip(x, y)), fill=(120, 130, 140), width=9, joint="curve")
    draw.line(list(zip(x, y)), fill=(222, 228, 232), width=5, joint="curve")
    for k in range(10):
        i = int(rng.integers(160))
        draw.ellipse((x[i]-7, y[i]-7, x[i]+7, y[i]+7), fill=TEAMS[k][1], outline=white)
    done("map", image)
    image, draw = panel("pitboard", (22, 22, 24))
    for y, text, ink in ((54, "P 3", (246, 214, 40)), (134, "-1.4", white), (214, "+0.8", white), (284, "L 12", (246, 214, 40))):
        write(draw, text, (120, y), 74, ink, 210)
    done("pitboard", image)
    image, draw = panel("chequer", white)
    for i in range(16):
        for j in range(8):
            if (i+j) % 2:
                draw.rectangle((i*32, j*32, i*32+31, j*32+31), fill=black)
    done("chequer", image)
    image, draw = panel("limit", white)
    draw.ellipse((6, 6, 249, 249), fill=(200, 24, 28))
    draw.ellipse((38, 38, 217, 217), fill=white)
    write(draw, "80", (128, 124), 116, black)
    done("limit", image)
    image, draw = panel("marshal", (232, 100, 20))
    write(draw, "SOS", (96, 92), 76, white, 160)
    done("marshal", image)
    # A season of weather.
    dust = rng.normal(0., 1., (64, 64))
    dust = np.asarray(Image.fromarray(dust.astype("f")).resize((SIZE, SIZE), Image.Resampling.BICUBIC))
    values = np.asarray(sheet, "f")*(1.-.025*np.clip(dust, 0., 2.))[..., None]
    return Image.fromarray(values.clip(0, 255).astype("uint8"))


if __name__ == "__main__":
    target = ROOT/"assets/music/grandprix_signs.jpg"
    paint().save(target, quality=93, subsampling=0)
    print(f"Written {target}")
