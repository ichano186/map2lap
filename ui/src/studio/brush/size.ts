/** Studio shows brush diameters in metres. Planting and deleting objects work with a radius. */
export const BRUSH_SIZE = [1, 100] as const;
export const BRUSH_RADIUS = [BRUSH_SIZE[0]/2, BRUSH_SIZE[1]/2] as const;
