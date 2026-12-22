"""The materials of the Amalfi song design's models, by the names tools/data/music/build_amalfi.py gives them.

A SURFACES entry is a photo from assets/textures brought to one mean colour, so the plaster of one scan paints a whole
street. A SOLID entry is a plain colour for things too small to show a grain.
"""

_PLASTER, _WORN = ("painted_plaster_wall", (2.2, 2.2)), ("yellow_plaster", (2.4, 2.4))
_BOARD = ("distressed_painted_planks", (1.6, 1.6))
# scan, metres per repeat across and up, colour the photo is brought to (None keeps its own), specular
SURFACES = {
    # Facades, bleached by salt and sun.
    "pesca": (*_WORN, (232, 172, 128), .02), "bianco": ("white_stucco_02", (2., 2.), (234, 228, 212), .02),
    "rosa": (*_PLASTER, (222, 152, 138), .02), "giallo": (*_WORN, (236, 194, 104), .02), "terra": (*_WORN, (198, 104, 72), .02),
    "salmone": (*_PLASTER, (228, 132, 104), .02), "crema": (*_PLASTER, (236, 218, 176), .02), "celeste": (*_PLASTER, (150, 186, 200), .02),
    "lime": ("white_stucco_02", (2., 2.), (230, 226, 214), .02),
    # Stone, floors and roofs.
    "stone": ("stone_wall", (2.4, 2.4), (164, 152, 130), .02), "tower": ("castle_wall_slates", (4.4, 4.4), (158, 146, 124), .02),
    "drystone": ("stone_wall", (2., 2.), (118, 108, 88), .02), "basalt": ("patterned_cobblestone", (2., 2.), (92, 88, 84), .06),
    "cotto": ("terracotta_floor_tiles", (1.6, 1.6), (178, 104, 72), .05), "tiles": ("roof_tiles", (2.4, 2.4), (176, 104, 70), .03),
    "soil": ("brown_mud_02", (2.5, 2.5), (124, 96, 68), .01), "concrete": ("Concrete034", (3., 1.5), (172, 166, 152), .03),
    # Wood, paint and weave.
    "wood": ("weathered_planks", (2., 2.), (124, 98, 70), .04), "plank": ("weathered_planks", (2., 2.), (168, 138, 98), .05),
    "teak": ("wood_cabinet_worn_long", (1., .5), (164, 104, 58), .12), "mahogany": ("wood_cabinet_worn_long", (1.2, .5), (124, 50, 24), .35),
    "greenpaint": (*_BOARD, (48, 96, 70), .08), "bluepaint": (*_BOARD, (52, 104, 152), .08), "whitepaint": (*_BOARD, (222, 220, 208), .08),
    "redpaint": (*_BOARD, (170, 52, 38), .08), "straw": ("bamboo_wall_02", (1.2, 1.2), (196, 154, 96), .04),
    "canvas": ("painted_plaster_wall", (3., 3.), (240, 236, 222), .02),
}
# Plain colours of small things, and what glows at night.
SOLID = {
    "white": (238, 234, 222), "dark": (30, 28, 27), "black": (20, 20, 20), "glass": (40, 56, 62), "steel": (164, 168, 170), "chrome": (206, 210, 212),
    "iron": (38, 44, 42), "brass": (150, 116, 56), "gold": (204, 154, 52), "rubber": (30, 30, 31), "rope": (170, 146, 106), "leather": (92, 56, 34),
    "blue": (44, 98, 160), "sky": (116, 168, 210), "cloth": (206, 78, 54), "greencloth": (52, 122, 84), "lemoncloth": (244, 206, 70), "sun": (246, 212, 96),
    "flag": (198, 34, 30), "majblue": (30, 74, 152), "majgreen": (48, 132, 92), "sea": (52, 142, 158), "sitablue": (38, 92, 168), "amber": (240, 160, 48),
    "navy": (22, 38, 55), "coachglass": (48, 76, 91), "screen": (33, 54, 72),
    "crema2": (238, 222, 184), "mintpaint": (142, 194, 172), "skypaint": (138, 184, 206), "ferrydeck": (92, 122, 122), "limoncello": (244, 226, 92), "lemon": (248, 210, 38), "orange": (236, 128, 30),
    "leaf": (62, 98, 38), "leaf2": (92, 130, 52), "leafdark": (40, 70, 32), "bougain": (202, 44, 113), "geranium": (214, 40, 42),
    "carmine": (158, 32, 73),
    "window": (255, 206, 132), "shoplight": (158, 122, 76), "bulb": (255, 226, 160), "bulb_red": (240, 72, 48), "bulb_blue": (74, 134, 236), "bulb_green": (88, 200, 104),
}
