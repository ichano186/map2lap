const FACADE = /^(fac|shp|off)_\d+(?:_house_[a-z_]*)?_([0-2])$/;       // (make_obj.BLD_KINDS: <kind>_<colour>_<brightness>; those with windows: facades.GLOWING)
export const WINDOW_COLOUR = "#d9a566";
export const LAMP_COLOUR = "#fff0c0";

/** The file of the glow mask of a material, null for one with no windows. Pure. */
export function glowFile(material: string) {
  const match = FACADE.exec(material);
  return match ? `glow_${match[1]}_${match[2]}.png` : null;
}

/** Whether a material is the glass of a street lamp's head. Pure. */
export function isLampGlass(material: string) { return material === "lamp_glass"; }
