"""The generator and Studio use the same two-layer CSP water display, with local filenames only."""

KINDS = {"water": (1.0, 0.7), "foam": (2.2, 0.9)}

ANIM_LUA = """\
-- Animated comic water (CSP Scriptable Display): the base texture flows slowly, a wave layer runs the other way.
local t = 0
local SPEED = {SPEED}

local function tiled(img, ox, oy, size, color)
  for i = -1, 0 do
    for j = -1, 0 do
      local p = vec2((i + ox) * size.x, (j + oy) * size.y)
      ui.drawImage(img, p, p + size, color)
    end
  end
end

function update(dt)
  t = t + dt
  local s = ac.currentDisplayTextureResolution()
  tiled('{BASE}', (t * 0.020 * SPEED) % 1, (t * 0.012 * SPEED) % 1, s, rgbm.colors.white)
  tiled('{OVERLAY}', (-t * 0.035 * SPEED) % 1, (t * 0.022 * SPEED) % 1, s, rgbm(1, 1, 1, {WAVES}))
end
"""


def animation(kind, prefix=""):
    """CSP script for the named surface and its local image prefix. Pure."""
    speed, strength = KINDS[kind]
    overlay = prefix + "waves.png" if prefix else "water_waves.png"
    return (ANIM_LUA.replace("{BASE}", prefix + kind + ".png").replace("{OVERLAY}", overlay)
            .replace("{SPEED}", str(speed)).replace("{WAVES}", str(strength)))


def templates():
    """The display script and configuration snippet for each Studio surface. Pure."""
    files = {}
    for kind in KINDS:
        stem = "studio_" + kind
        files[f"extension/{stem}.lua"] = animation(kind, "studio_")
        files[f"extension/{stem}.ini"] = (f"\n[SCRIPTABLE_DISPLAY_...]\nMESHES = nocol_{stem}_?\n"
                                         f"KEEP_BACKGROUND = 0\nINTERACTIVE = 0\nSCRIPT = {stem}.lua\n")
    return files
