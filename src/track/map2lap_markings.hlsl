// A lane is narrow across the screen and can cover many metres along the road in one pixel.
// Integrate the dash along the lane and filter the actual transverse paint profile separately.
// gMarkings: 0 unpainted, 1 neon, 2 white (Alpine and Morocco), 3 worn yellow (Favelas),
// 4 solid yellow between white lane lines (Norway, Redwood).
float dashArea(float x, float period, float filled) {
  float cycles = floor(x / period);
  return cycles * filled + min(x - cycles * period, filled);
}

float3 markings(float2 uv, float3 base) {
  float lanes = uv.x * gPanels;
  float seam = floor(lanes + .5);
  // Alpine and Space atlases are always drawn on four-metre lanes, stretched on circuits.
  float pitch = gMarkings > 2.5 && gMarkings < 3.5 ? gLane : 4;
  float x = lanes * pitch;
  float z = uv.y * gTile;
  float across = length(float2(ddx(x), ddy(x)));
  float along = length(float2(ddx(z), ddy(z)));
  float offset = abs(lanes - seam) * pitch;
  float mixIn = smoothstep(.19, 1.28, along) * (1 - smoothstep(.22, .58, across));
  mixIn *= 1 - smoothstep(.35, .97, offset);
  // Native filtering already resolves the near field. Keep the outer boundaries and stone runs unchanged.
  [branch] if (gMarkings < .5 || seam < .5 || seam >= gPanels-.5 || mixIn <= 0) return base;

  bool middle = seam == floor(gPanels * .5);
  bool neon = gMarkings < 1.5;
  bool white = !neon && gMarkings < 2.5;
  // Filter an area about one pixel wide. A little longitudinal averaging keeps grain and chipped paint calm.
  float2 dx = float2(max(.008, across) / (gPanels * pitch), 0);
  float2 dy = float2(0, clamp(3 * across, .12, .48) / gTile);
  float3 stroke;
  [branch] if (middle && !white) {
    // Keep the gap between the strokes. At speed, projecting individual transverse joints or
    // chips onto this very thin strip makes them blink. Use fixed cross sections away from joints.
    stroke = txBase.SampleGrad(samAnisotropic, float2(uv.x, .17), dx, dy).rgb;
    if (!neon) {
      stroke += txBase.SampleGrad(samAnisotropic, float2(uv.x, .39), dx, dy).rgb;
      stroke += txBase.SampleGrad(samAnisotropic, float2(uv.x, .79), dx, dy).rgb;
      stroke *= 1./3.;
    }
  } else {
    // Project the whole pixel onto the periodic dash to avoid flicker at its two ends and beyond the horizon.
    float period = middle ? 16 : 8;
    float filled = neon ? 5 : white || gMarkings > 3.5 ? period * .375 : 2.8;
    float start = neon ? 1.5 : 0;
    float t = frac((z-start) / period) * period;
    float cover = (dashArea(t + .5 * along, period, filled) - dashArea(t - .5 * along, period, filled)) / along;
    float2 ink = float2(uv.x, (start + .5 * filled) / gTile);
    // Avoid sampling the dark transverse joint between two enamel panels.
    float2 gap = float2(uv.x, (start + (neon ? 5.65 : .5 * (period+filled))) / gTile);
    float3 onDash = txBase.SampleGrad(samAnisotropic, ink, dx, dy).rgb;
    float3 between = txBase.SampleGrad(samAnisotropic, gap, dx, dy).rgb;
    stroke = lerp(between, onDash, saturate(cover));
  }
  return lerp(base, stroke, mixIn);
}
