"""The materials of the Ha Long song design's models, by the names tools/data/music/build_halong.py gives them.

A SURFACES entry is a photo from assets/textures brought to one mean colour, so the plaster of one scan paints a whole
street. A SOLID entry is a plain colour for things too small to show a grain.
"""

# scan, metres per repeat across and up, colour the photo is brought to (None keeps its own), specular
SURFACES = {
    "ochre": ("yellow_plaster", (2., 2.), (214, 164, 72), .02), "cream": ("painted_plaster_wall", (2., 2.), (222, 208, 176), .02),
    "mint": ("painted_plaster_wall", (2., 2.), (138, 186, 164), .02), "sky": ("painted_plaster_wall", (2., 2.), (122, 170, 198), .02),
    "rose": ("painted_plaster_wall", (2., 2.), (212, 150, 130), .02), "lime": ("painted_plaster_wall", (2., 2.), (226, 222, 208), .02),
    "damp": ("worn_mossy_plasterwall", (3.6, 3.6), (166, 164, 150), .02), "concrete": ("Concrete034", (3., 1.5), (150, 147, 138), .03),
    "tiles": ("ceramic_roof_01", (3.5, 3.5), (122, 88, 68), .05), "redtiles": ("clay_roof_tiles_02", (2.5, 2.5), (150, 74, 46), .05),
    "iron": ("worn_corrugated_iron", (1.8, 1.8), (142, 146, 148), .14), "blueiron": ("worn_corrugated_iron", (1.8, 1.8), (72, 118, 152), .12),
    "rediron": ("rusty_painted_metal", (2.2, 2.2), (142, 62, 46), .10), "teak": ("wood_cabinet_worn_long", (1., .5), (104, 58, 34), .10),
    "plank": ("weathered_planks", (2., 2.), (112, 94, 76), .04), "bluepaint": ("distressed_painted_planks", (1.6, 1.6), (54, 122, 158), .08),
    "greenpaint": ("distressed_painted_planks", (1.6, 1.6), (58, 130, 100), .08), "redpaint": ("distressed_painted_planks", (1.6, 1.6), (160, 50, 38), .08),
    "whitepaint": ("distressed_painted_planks", (1.6, 1.6), (206, 204, 192), .08), "bamboo": ("bamboo_wall", (2., 2.), (172, 138, 86), .06),
    "mat": ("bamboo_wall_02", (1.7, 1.7), (168, 128, 78), .04), "thatch": ("reed_roof_03", (2.5, 2.5), (124, 102, 68), .02),
    "shutter": ("painted_metal_shutter", (2., 2.), (156, 160, 156), .12), "blueshutter": ("painted_metal_shutter", (2., 2.), (74, 108, 128), .12),
    "stone": ("mossy_stone_wall", (2., 2.), (112, 110, 96), .02), "coral": ("coral_stone_wall", (2., 2.), (158, 150, 130), .02),
    "sail": ("painted_plaster_wall", (2.6, 2.6), (158, 60, 32), .01), "paving": ("PavingStones151", (2., 2.), (142, 134, 120), .03),
}
# Plain colours of small things, and what glows at night.
SOLID = {"glass": (38, 52, 58), "dark": (26, 24, 22), "gold": (204, 154, 52), "rubber": (28, 28, 28), "drum": (32, 86, 158),
         "net": (44, 116, 104), "flag": (206, 30, 28), "star": (252, 214, 40), "steel": (158, 162, 164), "lantern_red": (212, 38, 26),
         "lantern_gold": (240, 172, 48), "lantern_blue": (58, 118, 190), "lantern_green": (72, 158, 92), "window": (250, 206, 138),
         "orange": (232, 126, 28), "lemon": (226, 208, 56), "dragon": (206, 46, 96), "leaf": (62, 104, 40), "melon": (52, 98, 44),
         "lacquer": (138, 26, 22), "white": (232, 230, 222), "black": (20, 20, 20), "rope": (150, 124, 84), "cloth": (198, 72, 44),
         "bluecloth": (52, 98, 162), "greencloth": (60, 128, 84), "skin": (126, 88, 58)}
