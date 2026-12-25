# Song tracks

A song becomes a Route (point-to-point road) or a Circuit (lap), each in a design
(the world around it). Layout decides timing, lanes and road geometry; design decides surroundings, runoff, tunnels and
effects. The audio helpers are in [rust.md](rust.md#csp-music-helper).

## Where things are

| What | Where |
|---|---|
| Build a song track: steps, shared racing deck, lanes, design choice | `src/track/songtrack.py` (`build_song`, `BUILD_STEPS`, `DEFAULT_LANES`, `resolve_design`) |
| Racing mesh, KN5 row splits, streamed Radio launch pad | `track/songdeck.py` |
| Install, marker, listing, energy windows for the preview | `src/app/musictrack.py`, marker `data/map2lap_music.json` |
| Melody notes of an import | `app/songnotes.py` → `notes.json` |
| Route profiles, melody steering, gate widths | `track/songroute.py` |
| Circuit: apexes on musical accents, closing the lap | `track/songrace.py` |
| Shared timing, banking, lane changes and energy-based elevation | `track/songcourse.py` |
| Presets and playback of older installs | `track/songpresets.py` (`PRESETS`, `PLAYBACK`) |
| Space | `track/songspace.py` (shipyard, asteroid belt and solar observatory), `map2lap_orbital.lua` (bearings, running lights and mirror) |
| Sky, planets, orbit debris | `track/songsky.py`, `track/songorbit.py`, `src/track/map2lap_moon.lua`; textures baked by `tools/planet_textures.py` |
| Worlds (terrain per design) | `track/songmars.py` (`planet`, `LANDSCAPES`, kerbs), `songcliffs` (escarpments and rock textures), `songice`, `songlava`, `songjungle`, `songocean`, `songalien`, `songpolar`, `songlandscape`, `songcanopy`, `songaquarium`, `songground` |
| Ocean | `songocean.py` (reef, schools, passages), `songaquarium.py` (tube, backdrop and sand), `map2lap_swim.lua`, `map2lap_ocean.lua` and `map2lap_ocean.hlsl` |
| Desert | `track/songdesert.py` (dunes, salt pans, verge, pump pivots and modular oil works), `map2lap_desert.lua` (pump drive, wind and flares) |
| Alpine | `track/songalpine.py` (massifs, rock styles, photo ground, GrassFX, trees), `songalpinepit.py` (pit village, grandstand, gates), `songalpinepaving.py` (the pit lane's painted floor), `songalpinevillage.py` (village, inn, cable car, flyers), `songalpinefarm.py` (farms, chapels, herds, flowers, boulders, pasture fence, marker posts) + `map2lap_alpine.lua` (instances), `map2lap_alpineair.lua` (moving cabins, gliders, balloons, birds), `map2lap_alpinesky.lua` (panorama) |
| Redwood | `track/songredwood.py` (relief, giants, ferns, trees over the road), `songredwoodroad.py` (deck, shoulder and pit floor), `songredwoodside.py` (trunk sleeves, timber rails, finishes), `songredwoodpit.py` (ranger station pit, gates), `songredwoodlife.py` (bridges, clearings, rest stops) + `map2lap_redwood.lua` (view distances), `map2lap_redwoodair.lua` (mist and sunbeams) |
| Morocco | `track/songatlas.py` (Atlas relief, dry washes and TreeFX oases), `songmorocco.py` (bay, villages, markets, arches and pit), `map2lap_morocco.lua` (view distances, sea) |
| Favelas | `track/songtijuca.py` (granite domes and forest), `songasfalto.py` (patched asphalt, setts and gutters), `songfavelas.py` (street, garages and timing), `songbairros.py` (plots and plants), `songpostes.py` (wires and lamps), `map2lap_favelas.lua` (view distances, lit windows) |
| Ha Long | `track/songkarst.py` (coast, sea level, rice terraces, stations of tunnels and arches), `songhalongbay.py` (limestone towers, tunnel mountain, boats, water), `songhalong.py` (villages, wayside, lamps, pit and timing), `songhalongroad.py` (asphalt, patches and concrete slabs), `songhalongkit.py` + `songhalongpaint.py` (limestone, model library and paints), `map2lap_halong.lua` (sea, fields, haze) |
| Amalfi | `track/songcostiera.py` (cliff, sea on one side, beaches, macchia), `songamalfi.py` (stacked villages, lemon terraces, wayside, fleet, pit and timing), `songamalfifar.py` (distant house façades), `songamalfiroad.py` (asphalt and basalt cobbles), `songamalfipaint.py`, `map2lap_amalfi.lua` (sea, haze) |
| Placed models around the camera | `track/songplaces.py` (`write` stores a design's models and places, makes the simple copies for the distance with the bundled simplifier and measures from where on each shows) → `map2lap_places.lua` (loads what is within reach, in up to three levels; the design's script hands it its view distances). A new design calls `write` and names view distances by the start of a role, nothing else |
| Both coasts | `track/songkit.py` (a village's model library with three levels of detail), `map2lap_coast.lua` (view distances, rocking hulls, lamps after dark, wind) |
| Norway | `track/songnorway.py` (sea, lakes, mountains, water's bed), `songnorwaycoast.py` (which side the water lies on, where bridges, tunnels and villages stand), `songnorwaybridge.py` (bridges and tunnels), `songnorwayside.py` (rails, snowbanks, villages, boats, lamps), `songnorwaykit.py` (models and paints), `songnorwaypit.py` (pit, start and finish gates), `songnorwayroad.py` (asphalt), `songnorwaytrees.py`, `map2lap_norway.lua` (instances, swell, windows, lighthouse), `map2lap_norwaysky.lua` (dusk, northern lights, haze, water) |
| Grand Prix | `track/songgp.py` (meadows, woodland and gravel traps), `songgprunoff.py` (corner speeds and widths), `songgproad.py` (paving and rubber), `songgppit.py` (pit and gantries), `songgpkit.py` (finishes), `songgpside.py` and `map2lap_grandprix.lua` (roadside models) |
| Touge | `track/songtouge.py` (hillside, cedar forest, yellow centre line, gutter), `songtougesites.py` (level places for buildings and lookouts), `songtougeside.py` (rails, walls, signs, village, lamps and timing), `map2lap_touge.lua` (view distances), `map2lap_tougesky.lua` (town lights on the plain) |
| Daylight streets | `track/songtown.py` (model libraries, timing signs and lights), `songretaining.py` and `songmasonry.py` (retaining walls) |
| City | `track/songfrontages.py`, `songcity.py`, `songskyline.py`, `songoverhead.py`, `songunderpass.py`, `map2lap_neoncity.lua`, `map2lap_shops.hlsl` |
| Tunnels, portals, fans | `track/songstructures.py` (`tunnel_layout`, `_vault`), `songportal.py`, `songglacier.py`, `songlavatube.py` |
| Finished textures and trees between builds | `track/songcache.py`, painted by processes of `track/songahead.py`; rules in [architecture.md](architecture.md#build-caches-and-comparisons) |
| Installed Route barriers | `track/songbarriers.py` (models and placements), `map2lap_barriers.lua` (CSP rendering) |
| Installed Route runoff props | `track/songrunoff.py` (placements), `songlandscape.write_library` (shared with barriers), `map2lap_runoff.lua` (streaming and impacts) |
| Grandstands of Morocco, Ha Long, Amalfi, Norway, Redwood and Touge | `track/songstand.py` (place, room, paints, title board and lamps; the models come from `tools/data/music/build_medina_stand.py` and `build_stands.py`) |
| Pit, grandstand, displays, rails | `track/songpit.py`, `songjet.py` + `map2lap_jet.lua`, `songrails.py`, `map2lap_pitwall.lua` |
| Morocco, Favelas, Ha Long and Amalfi at night | `track/songlamps.py` (fixed fittings), `songrooms.py` + `map2lap_rooms.lua` (house windows and nearby light sources) |
| Road paint, wear, wet look, cassettes | `track/songwear.py` + `map2lap_roadwear.lua` + `map2lap_markings.hlsl`, `songwet.py` + `map2lap_wet.hlsl`, `songcassette.py` |
| Scenery placement, clearances | `track/songscenery.py` |
| Jointed rails and snowbanks | `track/songtown.py` (`panels` fits the final model to the start line on circuits and leaves openings clear) |
| Norway, Redwood and Grand Prix road and pit textures | `track/songpaving.py` (grain, repairs, concrete and material helpers), the individual road modules choose the finishes |
| Ha Long and Amalfi model builds | `tools/data/music/coastal_models.py` builds the common Blender scene from the kit selected by either build script |
| Traffic: lanes, upgrade at launch, the CSP traffic mode | `track/songtraffic.py`, `src/acapp/map2lap-traffic/` (`mode`, `bends`, `merge`, `lamps`, `incidents`) |
| AI line on song tracks | `track/songline.py`; generic AI line: [ac-rules.md](ac-rules.md#ai-line) |
| Soundtrack, Shuffle | `src/track/map2lap_soundtrack.lua`, staging in `app/musictrack.py`, `extension/map2lap_shuffle` |
| Live drives (Radio, local plans) | `track/songlive.py`, `songliveworld.py`, `songradio.py`, `src/track/map2lap_live.lua`, session files in `app/multiplayer.py` |
| Bundled song | `assets/music/songs/Jupiter` contains the Vorbis recording and its saved analysis. Local imports live in `library/music`. |
| Scenery models | `assets/music/*.glb`. Blender projects in `tools/data/music/` stay local. See the [export commands](../tools/README.md). |
| Compare Circuits with Kunos layouts | `tools/circuit_reference.py` |
| The page | `ui/src/components/MusicPane.tsx` |

## Shared designs

[The catalogue](../assets/music/designs.json) contains one entry per world under `worlds`. Its key is the
lowercase ID stored in existing Song and Studio projects. The label and group feed both choosers.
`track/songdesign.py` validates the catalogue and supplies Python lookups. `ui/src/designCatalog.ts` imports the
same file at build time. The browser never has to request a recipe for a world switch.

- Keep the existing `autoSlot` numbers and pool size. They map song hashes to Circuit worlds independently of the
  menu order. Omit the slot for a new selectable world. Auto Route still selects Space.
- `terrain` selects the Song terrain builder and the Studio palette. Earth layers are keyed by mask channel
  in RGBA order and give scan, material, repeat length in metres and colour grade. The upright scan is selected
  from `cliffStyles`. Planet beds and cut faces carry their scan and grading in the same world entry.
  `textureSlot` preserves the order of the packed images across menu changes. Leave it out to append a new skin.
  The `road` profile selects the asphalt family, wet finish and Song gravel response.
- `layers` gives the placement kind, spacing in metres, optional scale and ordered model keys. A repeated key
  weights that choice. Reordering layers changes the seeded scenery. A key selects a model, a kit material
  (`medina:rose`) or an instance (`towers#0`). Runoff maps each role to its number of Blender variants and
  Studio switch. Keep glass and glow with the base model. The `subjects` overrides separate switch groups from
  physical placement. The `library` names refer to the original GLBs, stored once.
- `course` supplies shared dimensions in metres. The pit and gate kits, barriers, signs and structure type
  select the hardware. `structures` at the catalogue root defines which types need spans and which shells they
  bend. Both generators use the same minimum radius, bay limits and clearances. Studio fits its own short pit
  apron and preserves the author's centreline, banking, profile and endpoints.
- A world's `structures.crossings` lists Studio models that span a market street. Give each a
  separate `key` outside `layers` and a `halfOpening` measured from its centre to the inside of a
  pier in metres. A gate stands at each end of the market. For a repeated roof, `repeat.from`
  sets the first offset, `repeat.every` the interval and `repeat.leave` the end clearance, all in
  metres. These models follow the Gates & signs switch.
- `effects` lists trusted scripts, with an optional Song override for different assemblies. Only layout-derived
  numeric data travels in the named effect source. `modelEffects` gives socket motion and lamps in the units
  defined by `ui/src/studio/designEffects.ts`. Studio shares those transforms between preview, GLB and AC.
  `songdesign.modules` adds Lua dependencies when building, exporting or refreshing installed tracks.
  `map2lap_energy.lua` reads the playback clock and Shuffle selection. Each effect supplies its own idle value and
  loop setting. Load the module with `require` and keep it out of the config's script list.
- The `song` section holds world-specific parameters. [Track Studio](track-studio.md#fast-design) reads the
  farm and herd settings, forest species, neighbourhood palettes, village footprints, outcrop bands and
  school sizes from the same catalogue. The two generators keep their own geometry, sampling and random
  sequences. Studio derives sites from the authored road and finished terrain without a music analysis.

Grand Prix stores its roadside models in `extension/map2lap_grandprix.kn5` and their placements in
`map2lap_grandprix.json`. The Song script in the catalogue loads the near and far versions. The pit building,
timing gantries and six start signals belong to the main KN5. Studio uses its own instance loader and adapts
the pit to the available garage bays. The Editor Library exposes the full-size assemblies, including the two
gantries with both legs. All three use `songgpkit.finish_uv` to preserve the shade baked into the colour palette.

To add a design using existing kits, add a world entry, select matching terrain and structure builders and
reference the original assets. Add its Studio defaults to `LANDSCAPES` and select the relief builder.
Studio applies the standard rules for each layer kind on both retained and generated terrain. Add a
profile in `placement.ts` only for arrangements that need their own planner. New kinds of geometry or
motion need their own builder support. Run
`tools/check.py test_songdesign test_studio_scenery test_studio_effects`, the Studio tests and the UI build.
The offline asset pack, application and browser bundle must come from the same catalogue.

## Rules and traps

- A car put back on the road (`map2lap_respawn.lua`) must not start the song over or rebuild the live road under it. The script
  writes `at`, the `sim.gameTime` of its move, into the shared structure `Map2LapReturn`; every `ac.onCarJumped` listener that
  resets something returns early for 0.5 s after it. The layout is the same in each script that opens the structure.
- `songmars.CLIFF_WORLDS` supplies both the song catalogue and the phase list in `songtrack.build_steps`.
  The resolved design determines the steps, including on an automatically assigned Circuit. Alpine, Morocco,
  Favelas, Ha Long, Amalfi, Norway, Redwood, Touge, Grand Prix, Desert, Lava, Ice, Alien and Jungle share the terrain refinement and upright cliff bake in
  `songalpine`. Place scenery on the finished height field. `bake_faces` carves the steep faces while preserving
  their border vertices, normals, diffuse colour and material weights. The planets provide their own relief,
  colours and rock scans in `songcliffs` and spend fewer subdivisions on distant cliffs.
  Where two roads approach at different heights, `songretaining.rock` extends the upper lip below every
  crossed ground cell. Keep its relief and the Alien shelf colonies on their own side of the road bisector.
  The visual bank leaves the tyre contact strip intact. Keep each planet's mesh prefix for the CSP passes.
  The shared terrain arrays stay in one process. `songbuild` runs the road and pit textures alongside the terrain, partitions
  erosion and cliff samples, and collects tiles in input order. Draw random lattices before partitioning so a change
  in worker count cannot move a ridge. The server checks for Stop between steps and at checkpoints in each worker.
  A native operation in progress runs to its next checkpoint. The temporary track is discarded on cancellation.
- `songcourse.lane_split` places the double line, traffic and merge rails together. Magenta is on the
  left, cyan on the right. With oncoming traffic the extra lane on an odd-width road goes forward.
  A third lane opens on the right, a fourth on the left. A direct change between two and four opens
  both outside lanes together. Keep the two solid strokes on the same atlas seam through each taper.
  `songDivider` in the traffic plan counts panels left of the pair on the widest possible road.
  Only older plans without it need the sideways path correction when enabling oncoming traffic.
- Curviness leaves the target length fixed. Route changes the melody smoothing and steering response.
  Circuit selects fewer bar accents or extra beat peaks and scales the heading changes before closing the lap.
  Keep the radius and clearance checks for every setting. At 100% use the original plan and omit the field
  from the export so identical rebuilds keep their AC folder.
- All Route elevation profiles share the same horizontal centreline, banking and lane changes.
  Flat uses the Circuit energy curve for height alone, with at most 1% grade and 4 m between the
  lowest and highest points. The Radio packet carries the four profiles in `songroute.RADIO_PROFILES`.
- `songdeck.Deck` retains the roughly two-metre guide for scenery, paved shoulders, pits, traffic and signs.
  The driving surface has 16 strips across the width. Its target pitch along the centreline is 25 cm,
  reduced to 10 cm across crests, dips and changes of grade or cross slope of one percentage point per
  ten metres. A steady climb keeps the normal pitch. Cubic interpolation smooths the interior while the
  outside edges stay on the original shoulder chords. Keep these pitches in step with [Track Studio](track-studio.md).
  Radio keeps its original eight strips and two-metre spacing on the launch pad and streamed pieces.
- The exporter packs complete rows under the 65,535 vertex limit. Adjacent patches share a row and sample
  one extra interval for matching normals and tangents, including across changes of paving. Paving regions
  are assigned on the original guides. The first and last lap rows share lighting across the texture wrap.
- Only Route and Circuit can be generated. Installed Highway loops still have lap timing and playback in My tracks.
- City buildings start at full height. `songskyline.py` combines distant walls, roofs and luminous panels
  into one mesh per block of streets. Close and distant views use the same positions and colours.
  The renderer switches a whole block only when every building is more than 500 m away.
- Wet roads look up nearby lamps at the reflected point on the road. `songwet.py` packs positions and
  colours into a texture. The shader fades reflections between 300 and 400 m. Play and official
  packaging generate missing lookup and skyline files for earlier builds.
- Playback Off applies to installed songs. It skips the soundtrack player and restores full game volume for the
  session. The saved balance is independent of playback mode and also drives Radio.
- Song playback and Radio start at 21:00 unless the driver selects another hour. The lunar date sets
  the moon phase independently. The moon disc and one soft light on the nearby road follow WeatherFX's
  moon direction. Only on song tracks, Stage Mix lifts HDR brightness by 15% at night
  and reduces it in daylight. The song sky stays visible
  through the day with two-hour transitions at dawn and dusk, and yields to the water shell in Ocean.
- Space shuffles the three open passages over the clear spans. The force field remains the collision boundary.
  Only live playlist transitions use the common transfer tunnel. Both installed and live mirrors reflect the eye
  in local Z = 0 (Blender Y = 0). The nearest visible mirror shares one CSP GeometryShot across all its facets.
  Keep the bevels open behind the glass. Recessed gold plates compete with the reflection for depth at a distance.
  On installed tracks the orbital script removes those plates from older mirrors in memory when it binds them.
  The freighter's plasma core and blue ring share one textured surface. Rebuild the packed library and the
  matching `map2lap_plasma.png` together so older freighters can pick up the same artwork on Play.
  The live script drops the bearing and face references when their road piece retires.
- The lane atlas keeps its directional seam when the road changes width. At shallow angles a pixel can cover a whole
  dash along the lane and only a fraction of its width across it. `map2lap_markings.hlsl` integrates the longitudinal
  coverage of the dash and filters the paint across the lane separately. Keep the dash periods in sync with
  `songalpine`, `songcassette` and `songasfalto`. Live uses the same filter on the grid and on streamed road meshes.
  `musictrack.street_visuals` updates the wear pass at Play and when publishing a track with the wear maps.
- On a switchback the two legs can be a storey or more apart in the same terrain cell. The lower leg limits all
  corners of the terrain triangles under its verge and pavement. The upper one closes down to that ground with
  a separate wall. Map stone courses in metres along the lip and in world height. Place the Alpine fence on the
  actual grass strip. In town the unused part of `songroute.fields` limits the pavement and the fixtures it supports.
- At changes in lane count and on the pit entry and exit, `songrails` fits four-metre modules to the banked
  shoulder at one-metre intervals. Alpine uses timber on steel posts, Morocco uses stone with a tiled band and
  Favelas and Touge use painted concrete and Ha Long and Amalfi have modules of their own (`halong_rail.glb`, `amalfi_rail.glb`). Keep the outside rail and the lamp sockets on the same lateral inset.
  Keep the visible panels non-colliding. `songrails` fits two smooth, double-sided contact faces to the
  same ribs, down to the buried tips and up to full height at tunnel portals. Leave gaps between runs open.
  Use `1WALL_music_merge_rail_` at lane changes and `1WALL_music_access_rail_` at both pit mouths.
  The name must omit `PIT` because a second surface key cancels wall collision. The pit divider keeps
  its own `1WALL` even under a stone facing.
- Morocco and Favelas share a street atlas and night fittings. `songlamps` places the actual light meshes on
  the garage frames, pit divider, tapered approaches and timing gates. Each lens material drives a CSP light
  series and emission at night. Keep the board backlight separate from the six signal lenses controlled by AC.
  `songrooms` groups window triangles by shared corners and matches the distant panes to the near ones.
  The lamps of Ha Long and Amalfi glow through `map2lap_coast.lua`: the track config does not reach the materials of a model a
  script loads. Its tunnel floodlights have a dim series for the night and a strong one under the `HALONG_DAY` condition.
  Keep the glass cells in sync with the Blender atlases. Integer U identifies a room. Both the additive shader
  and the nearest 24 spill lights select it by room and placement, so it stays lit across a model change.
  Play and publishing can add window templates to existing town libraries. Fixed fittings require a rebuild.
- Favelas is an installed Route or Circuit. Keep the marked tunnel spans clear of forest and lookouts for the deepest
  streets. Street plots use the horizontal road footprint, the sloping kerb and the final ground under the back wall.
  The CSP library stores the used models once. A placement may specify a switch distance in its fourteenth field.
  The two detail levels share a transform. During travel the script budgets model changes and retiring
  nodes separately. A camera jump clears the old neighbourhood and fills the immediate street first.
  `songtijuca` sets shorter detail distances on the two dense broadleaf crowns in the forest. The models
  and placements stay the same. Keep those distances in the TreeFX cache key so Alpine keeps its own cuts.
- Ha Long: `songkarst.shape` decides sea level, bay side, tunnels and headlands and stores them in the plan. Everything
  later reads the plan. The bay keeps to one side of the road and the hills behind the other side reach about 200 m, or
  the road looks like a causeway. `mountain.refine` carves gorges, so the land side has a floor under it.
  `songhalongbay.tunnels` bends the straight mountain of `halong_karst.glb` along the road. It is unique to each track,
  goes into the library as `tunnel0`, `tunnel1`, ... and widens its bore for more lanes. Its floodlights have no night
  condition. The towers multiply their own colour map with a grain that repeats every 5.5 m (`ksPerPixelMultiMap`; the
  colour map's alpha is 0 to let it through, and the light values are doubled because the grain's mean is one half).
  Every paving material must stand in `OCCLUDING_MATERIALS`, or GrassFX grows through it.
  AC draws a face only from its front, while Blender's previews show both sides. Build a wall with `facing` or `wall` of
  the kit scripts. Cloth needs `sheet(two=True)`, whose reverse lies 2 mm behind, or Blender's export drops it as a double.
  Each copy of a rock has a normal map of its own (`songhalongkit.relief`): the full model's map only holds what its own
  mesh lacks, so on a coarser mesh the light would jump. A distant copy keeps every paint and draws random things through
  `own`, or its colours and places differ from the full model's.
  Every string of lanterns over a street hangs from two `mast`s on the pavements, as the houses stand too far back.
- Amalfi: `songcostiera.seaward` fixes the sea's side once: outside a Circuit, outside the bow of a Route. `ground` is a
  function of the distance to the road alone, evaluated on both grids, so land and sea meet without a step. The carver may
  add buttresses but only shallow gullies, or its gorges would fall below the road. Houses stand on the slope through
  `Coast.perch`: the floor at the ground under the front, the back in the hill, eight metres of foundation in the open.
  The rocks and the tunnel are Ha Long's with a tint (`songhalongkit.Rocks`). `songrooms` pairs the `glass` panes of
  the two detailed models. Keep window openings at the same positions and reserve that paint for glass.
  `songamalfifar` projects the second model onto four walls and a roof. The distant walls end at the glass so the
  night pass can fade out over them. Plaster defines the roof height. The texture mipmaps average out distant
  shutters and bars. Only the larger surfaces cast shadows on nearby buildings.
  `_clear_road` checks the combined TreeFX list against both verges, pavements and the full pit apron. It checks all
  crown sizes and keeps trees on the hills above tunnels. GrassFX separately needs the basalt in its occlusion list.
- Touge is a night design, although `songscenery.DAYLIGHT` lists it: that list only means "no neon, own pit and gates".
  Its gutter `1ROAD_touge_gutter_` is driveable, 10 cm deep with flanks a tyre climbs. The terrain below it uses the
  deeper `songtouge.LAWN`. `songtougesites` grades the ground for buildings before the cedars are planted. Rails and
  walls follow from the finished ground: a wall's shoulder must end inside the slope (`songtougeside.WALL`, `FRAME`).
  Lamp glass (`light_*` in `touge.glb`) goes into the track's KN5, since CSP's light series only find materials there.
- On the Favelas deck each stretch of asphalt or granite is a consecutive run of triangles on the original
  `1ROAD_deck_music` surface. Preserve row and face order for AI line recovery. The road detail and wear maps
  share a 32 m repeat. Pavement damage comes from colour and normal maps. The wet pass uses a fraction of the
  City reflections, leaving a subtle sheen in the joints. The curb bounds a driveable concrete drain.
  At its outer edge `songscenery._rounded_wall` joins segment midpoints with tangent curves. Only this
  invisible collision strip is rounded. The slabs, grilles and buildings have no collision.
- Morocco starts at 16:00. Like Alpine it is a choice for installed Routes and Circuits only. Automatic selections and
  the live worlds stay unchanged. `songmorocco.quarters` expands tunnel spans into streets, reserving both pit mouths.
  Only the gravel narrows in town. Both the wall and the pavement follow `field_edges`. The gates fit across both walls.
  At the timing line, the outer piers stand behind the wall. The pit-side pier narrows at its foot to fit the divider.
  The daylight designs reuse compressed texture maps in the server. Cache keys include source pixels and mip settings.
  In the medina kit, cut the actual wall behind window panes so both surfaces cannot compete at distance.
  `songmorocco.refresh_windows` recognises the old factory meshes by their index counts and checksums. Play and
  publishing leave edited meshes, other models, the texture sheets and the placement list alone.
- Morocco shares Alpine's erosion, displaced cliff faces and upright texture mapping. Carve the bay before baking the
  terrain and use that same grid for the hill villages. Fit the entire ellipse clear of all returns or skip the bay.
  Open the mouth to the horizon only if the widening channel clears every other road segment. In the water mesh,
  UV axes run along and away from shore, one repeat per 12 m. The surf pass in `map2lap_morocco.lua` uses that frame,
  the sea bed's shoreline function and simulation time over CSP's `Material_Water`.
  Each building or market model is stored once in `map2lap_morocco.kn5`. Its placement row holds the name, foot, side,
  up and look in AC coordinates. Fronts face local −Z. Stands and pots follow the street grade. Paint the lower
  facade and trim as successive rings of the same wall to keep depth stable at a distance.
  On open sections, markers and chevrons stand on the wall cap. Pebbles, aloe and flowering shrubs form scattered groups in the outer half of the
  banked runoff. Fit each crown across the narrowest of three adjacent rows. Preserve the `1GRAVEL` contact strip and set its WAV and CSP surface type to sand in Morocco.
- Alpine is daylight: `songalpine.daylight` replaces the neon deck's self-lit materials by name, so a new glowing
  material on the shared deck needs an entry in `DAYLIGHT`. Alpine is only chosen, never drawn by a song's hash, and
  live drives fall back to another design. Play starts it at 13:00.
- Alpine's mountains get their look from shape and one baked map, not from photos: `songalpine.furrows` cuts branching
  erosion gullies down the slopes, `_macro` bakes beds, stains, debris and shade over the whole terrain, and `GRADE`
  flattens each photo so its repeat never shows across the valley. A rock style must not let a direction vary with the
  place and multiply it by a coordinate: far from the origin its steps crowd into a comb.
- Alpine's cliffs are a mesh of their own, and its border with the ground zigzags along the grid's triangles. Both sides
  must show the same there: `_faces` paints a map and a layer mask for all cliffs that start at the border with the
  ground's own pixels. Never colour the cliff material on its own. The terrain casts shadows only at a low sun
  (`CONFIG`), and photos go in as DDS with calmer mip levels (`mipped`), or far rock flickers.
- Alpine's Blender models hold geometry, UVs in metres and material names. `songalpinepit.SURFACES` maps the names to
  photos in `assets/textures`. Buildings, fence bays and posts are stored once in `map2lap_alpine.kn5`; add a model
  there and placement rows, never baked copies. The pasture fence stands on the invisible collision line.
- Alpine's village is founded before the farms: `songalpinevillage.settle` levels a plot under each building, so whatever
  follows reads the returned ground, never the one before. The cable car is a search for a line that clears ground, road
  and pit; a mountain without one gets none, and a track holds its own ropes as the model `cable`.
- Alpine's pit floor is one picture four boxes long. `songalpinepaving.lay` maps it onto the shared pit lane, so its
  paint and wear line up with the boxes only as long as `songpit.BAY` and the working lines stay what they are.
- The Alpine panorama is turned once, at the start, to AC's sun. Its mountains keep their place when the sun moves on.
- Norway lays its waters before its ground: `songnorwaycoast.survey` puts the open water on one side of the road and gives
  every stretch far above the sea a lake of its own level. A lake exists only where the natural ground can hold it
  (`songnorway.lakes`), a ridge divides waters of different height (`divides`) and a sill closes the rest (`dams`). A sheet
  of water over lower land would hang in the air, so a new rule for the ground needs a look at all three.
- The cliff mesh has no layer for thin snow. `songnorway.layers` puts rock around every steep face, as Alpine does; without
  it pale triangles show on the snow slopes by day.
- A KN5 holds each picture's name once. Norway's ground owns `norway_snow.dds`, its models use `norway_paint_*`.
- `rail` in the catalogue also dresses the rails at lane changes and at the pit's access roads (`songrails`). Norway's
  comes from `songnorwaykit.guardrail` and is turned round on the left, because its beam has a front.
- Norway's `_swatch` counts v upwards because KN5 stores it negated. With the wrong sign every plain paint of the models
  shows another colour, and the models still look right in Blender.
- Norway's evening is brighter than AC draws it: `lift` multiplies the finished picture. `dynamic::hdr` and
  `dynamic::screen` hold the last frame, so adding from them feeds back on itself. Lamps and windows go through the same
  multiplication: raise a `GLOW` value and they turn red.
- Norway's drawn sky is a cube of 9.5 km half width. AC cuts off what lies beyond about 17 km, and the cube's corners lie
  1.73 times as far as its faces. A larger cube leaves a black triangle in the sky.
- The northern lights, the haze and the swell follow `songEnergy` over about four seconds. They never answer a beat.
- Redwood's giants are TreeFX trees. `songredwoodside.sleeves` puts a detailed model over the lower 48 m of each trunk
  near the road, so `tools/data/music/redwood_shape.py` holds the one trunk shape both builders read: after a change
  there run both. Below the sleeve's top a tree must not bend, or its trunk shows beside the sleeve.
- CSP bends a tree by its share of the frame in `tree.ini`, so the giants stand in a frame four times their size
  (`STILL` in `build_redwood_trees.py`) and only their sprays move. Keep that factor when a giant is added.
- Redwood's places (`songredwoodlife.places`) shape the ground first: trees, ferns, soil and the retaining walls all ask
  `blocked`, `soil` or `spans`, so a new kind of place needs an entry in each. Every role of a kind has its turn before
  one returns. Models stay clear of the road below 5.5 m, which their test checks for every row.
- Redwood's deck wears four 16 m pictures (`songredwoodroad.courses`): plain road, and single repeats that are sealed,
  patched or full of needles. All end alike, so the deck may change between any two. `map2lap_markings.hlsl` colours
  distant lines from a few fixed metres of the picture; scars stay off those. A new road material belongs in the grass
  list of `songredwood.CONFIG`, or grass grows through it.
- `THIN` in `songtouge` and `songredwood` thins the forest: half of the cedars stay from 60 m beside the road, 60 % of the
  redwoods from 100 m. Studio reads both from `songRules.json`.
- Redwood's timber rail stands only outside bends, on bridges and above drops (`songredwoodside.fenced`).
- Redwood's mist is one full-screen pass. The song's energy thins it slowly, never on single beats, and its first
  metres stay clear, or pit boxes and the car ahead look smoky.
- Desert assemblies use the same local pivots on the installed and live roads. Live prepends the Desert script
  to its own so a retired road piece releases all its particle sources and bearings. The portal sign and old
  collision lining stay fixed when the seed selects different side equipment, crossings and portal crowns.
- **Planet and Ocean shaders do AC's colour work themselves** (decode sRGB, scale by `gWhiteRefPoint`), or night exposure turns
  them white. Give the water shell and projected caustics distinct HLSL source strings. CSP can reuse the
  shell program for both passes when only the defines differ.
- Ocean surrounds the continuous glass with wreck, coral, habitat and vent modules from `oceanpass.glb`.
  Fit each vertex with `songaquarium._fit` on the two wall lines. The reference glass spans 42 m with
  vertical sides up to 6 m. Use only clear runs outside the pit and keep the generic vaults and signs out.
- A complete rest pose lives in the KN5. One integer U tile per fish survives CSP vertex reordering.
  Within that tile the eight octopus arms occupy successive eighths of U. The sunfish projects its
  18 m vertical span onto V so the fins can scull without bending the body.
  Swimmers start moving at 840 m from the camera and reach full pace at 600 m.
  Beyond 420 m, limit mesh uploads to 30 Hz so distant schools cost less on long straights.
  The first five pose fields are X, Z, heading, scale and roll. Lua supplies pace and beat multipliers
  for older installs. Keep the two lower reef quarters aligned from frond tip to buried foot for sway.
  Live pieces own the swim and plant buffers and the caustic draw calls. Drop them with the visual meshes
  before the deferred collision retirement. The Ice flurry volume switches to slow marine particles underwater.
- Monolith runes use the bevels up close. As the rotating face narrows below a pixel per bevel,
  `map2lap_moon.lua` projects the markings onto a single plane and filters the mask by projected size.
  Keep the 512 × 1024 rune mask and its mip levels in sync with the shader.
- Installed Jungle, Desert, Ice, Lava and Alien Routes alternate two types of visual barrier every 300–1000 m.
  Share change stations across the road, clear of the pit mouths. Fit whole 6 m bays to each wall's own
  length, following intermediate rows even in one-metre steps around hairpins. Mirror the incoming cap
  along the wall on either side. The two caps stay within the gallery spacing of 1.4 m each.
  Store each model once in `extension/map2lap_barriers.kn5` and wall samples in `map2lap_barriers.json`.
  CSP loads bays within 500 m of the camera and releases them beyond 600 m. Straight bays share
  the model buffers. Only curves and reflected caps need their own vertices. The invisible boundary
  stays in the main KN5 and runs through passages regardless of camera position. Live draws its own barriers.
  Keep the raised Ice drift on Circuits only. The ploughed banks and snow fences on Routes already
  have their own crest. The terrain seam under them must descend from the rim.
- Installed Routes in all six landscapes load `extension/map2lap_runoff.kn5` from placements in
  `map2lap_runoff.json`. Ocean keeps its glass and protection rail and uses its own runoff atlas.
  The Blender export carries the class and rotation rules from `build_runoff.py` on each material.
  Pair body and glow by role, including models made entirely of glow. Place flat props in the middle of
  the gravel, wall props in the last metre and flying props between them. Skip narrow gaps and pit access.
  Use the local gravel slope as up so thin patches follow changes in bank. Local −Z faces the road
  on manufactured objects. All meshes are `nocol_`. Only flying props have a radius and height in the plan.
  Lua tests them against moving cars for animation alone. They return when the camera reloads the stretch.
  Ice mixes fractured glacier blocks with lanterns. Use the same placement for a lantern and its glass.
  `songlandscape._library_finish` controls the glass brightness and gives Desert clay a separate matte
  finish from the metal drums, including on the short end caps.
- **`PLANETS` order and size pick the planet by hash**: changing the table moves existing songs to other planets.
- Alien uses `mycelium.glb` because `alien.glb` is the pit crew. `songalien.passages` shuffles reef, fossil and
  ruin assemblies over the clear tunnel spans. The Blender sockets at ±20 m fit the two outer barriers, leaving
  the gravel open. `alien_fossil.py` sculpts the fossil's openings in the mesh. Its bone uses the gill atlas
  with a separate light level. `songalien.sites` spreads the shoals across both banks and the gaps between passages.
  The short verge colonies use the local terrain triangle and leave the pit access and the gravel clear.
  Only playlist transitions still use the common transfer tunnel.
- Keep the integer U offsets of the three jellyfish in `medusa`. `map2lap_medusa.lua` uses them to recover each
  bell and its filaments after vertex reordering. Live owns the animation buffers on each streamed piece.
- **No `1WALL_` mesh name may contain `pit`**: song tracks define the `PIT` surface ([ac-rules.md](ac-rules.md)).
- **Keep six separate `KS_START_LIGHT_0`…`5` meshes** and `data/startinglights.ini`, so AC drives them with the HUD lamps.
- **AI points lie between deck rows.** On a transverse triangle join AC's `AISpline::calculateNormals` can crash
  at load. `songline` matches the saved route to the original guides using the shoulder midpoints, fits the
  line on those guides and places interior samples inside the finer panels. Older two- and eight-strip
  decks retain their own row spacing.
- **A changed road takes a new folder number**: AC keeps personal bests by folder name.
- Keep `rocks` in `map2lap_orbit.json` paired with the textured meshes; older installs read hull colours from the UVs.
- Live drives: CSP commits collision in the background, so keep retired buffers alive an extra frame. On Proton with
  many CPUs CSP can crash committing streamed collision; Play limits Wine's CPUs ([release.md](release.md#linux)).
- Turning a neon divider off in the wear texture was tried and dropped: the line clips at full brightness.
- Damage and fuel switches go through `cfg/assists.ini`; the session watcher restores the driver's assists afterwards.
