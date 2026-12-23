"""Colours of the Grand Prix design that its Blender scripts and the track build share. No imports: Blender reads it too.

Every team on it is invented."""
# Name, main colour and second colour of the ten teams, along the lane.
TEAMS = (("VALDERA", (186, 24, 30), (240, 236, 226)), ("NORDFELL", (18, 44, 92), (92, 190, 226)),
         ("KESTRIN", (232, 116, 20), (30, 32, 38)), ("HALCYRA", (20, 122, 116), (226, 232, 230)),
         ("TALWYND", (236, 236, 232), (24, 66, 160)), ("BOREVAL", (20, 78, 48), (214, 178, 70)),
         ("ASTERIAN", (28, 30, 36), (206, 214, 220)), ("MIRENZO", (238, 192, 28), (30, 30, 34)),
         ("OBSIDAR", (92, 34, 116), (236, 122, 176)), ("ZEPHYRA", (54, 134, 214), (244, 246, 248)))
# Bare metal, which mirrors the sky, and paint. The V of a vertex in these finishes is its baked shade.
METAL = {"steel": (146, 150, 153), "chrome": (196, 200, 204), "iron": (58, 60, 63)}
PAINT = {"white": (222, 224, 224), "pearl": (190, 193, 195), "grey": (112, 116, 120), "dark": (40, 43, 49), "black": (22, 22, 24),
         "red": (186, 22, 28), "blue": (30, 78, 168), "navy": (24, 34, 72), "yellow": (236, 184, 24), "orange": (232, 100, 20),
         "green": (24, 104, 62), "cream": (214, 202, 178), "wood": (146, 104, 66), "leather": (58, 40, 30), "bottle": (26, 54, 34),
         "rubber": (33, 33, 34),
         **{f"{part}{k}": team[1+i] for k, team in enumerate(TEAMS) for i, part in enumerate(("team", "second"))}}
PLAIN = {**METAL, **PAINT}
# What a photo or a drawn surface looks like from afar, where one colour replaces it.
MEAN = {"rail": (150, 154, 157), "block": (150, 148, 143), "concrete": (150, 148, 143), "timber": (134, 92, 58)}
