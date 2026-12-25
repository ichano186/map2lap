"""The Library category that a shipped object is shown in, where its package's own does not say what it is.

A package's category is part of its id (objectlibrary.identity), and saved layouts, groups and tracks know a model by that id. It also
sets the material light in AC (trackmodels.light) and the foundation in Track Studio. So an object that belongs elsewhere in the Library
gets its place here, and its package stays as it is.
"""
from pathlib import Path
import re

# Names as in an asset's "builtin", without "song_" and without the number at the end: medina_adobe holds for all four adobe houses.
# The name of a whole kit holds for each object in it that has no entry of its own.
_NAMES = {
    "animal": """alpine_buzzard alpine_cowgraze alpine_cowlie alpine_cowstand alpine_lamb alpine_sheep alpine_sheepgraze
        halong_buffalograze halong_buffalolie halong_buffalostand mycelium_medusa redwood_elk redwood_life_bear redwood_life_eagle
        ocean_bannerfish ocean_barracuda ocean_hammerhead ocean_manta ocean_mola ocean_octopus ocean_sardine ocean_shark ocean_shoal
        ocean_tang ocean_turtle ocean_whale runoff_ocean_scallops runoff_ocean_stars""",
    # On wheels, on water, in the air and in space.
    "vehicle": """alpine_balloon alpine_glider alpine_tractor amalfi_ape amalfi_bus amalfi_cinquecento amalfi_ferry amalfi_gozzo
        amalfi_runabout amalfi_vespa amalfi_yacht beco_moto beco_scooter halong_basket halong_junk halong_sampan halong_trawler medina_boat
        norway_cara norway_carb norway_carc norway_rowboat norway_ship norway_sjarka norway_sjarkb norway_sjarkc orbital_carrier
        polar_freighter redwood_life_camper redwood_life_pickup touge_coupea touge_coupeb touge_coupec touge_couped""",
    "tree": """alpine_ash alpine_fir alpine_firb alpine_maple alpine_spruce alpine_spruceb amalfi_cypress amalfi_olive amalfi_pine atlas_date
        atlas_dateb halong_fan jungle_banyan jungle_bloom jungle_canopy jungle_fan jungle_flame jungle_grove jungle_ridge jungle_screw
        norway_birch norway_spruce norway_spruceb rainforest_areca rainforest_kapok rainforest_kapok_fork rainforest_kapok_wide
        rainforest_palm rainforest_raintree rainforest_thicket rainforest_treefern redwood_a redwood_b redwood_c redwood_d redwood_crown
        redwood_arch redwood_archb redwood_fallen redwood_fallenb redwood_fallenc redwood_sawna redwood_sawnb redwood_stump redwood_stumpb
        redwood_stumpc redwood_trunka redwood_trunkb redwood_trunkc redwood_trunkd redwood_life_snaga redwood_life_snagb redwood_life_snagc
        rio_embauba rio_jucara""",
    "bush": "amalfi_broom amalfi_macchia amalfi_oleander halong_bush souk_broom souk_oleander",
    "grass": "jungle_grass",
    "flower": "souk_flowers",
    # What grows on a reef or on the alien world counts as a plant too.
    "plant": """mycelium_bell mycelium_chalice mycelium_crook mycelium_lantern mycelium_nursery mycelium_shelf mycelium_tendrils mycelium_veil
        ocean_coral ocean_sponge oceanpass_anemones rainforest_fringe runoff_alien_bubbles runoff_alien_pods runoff_desert_tumbleweed
        runoff_jungle_roots runoff_ocean_anemone runoff_ocean_coral runoff_ocean_sponges wasteland_thorn""",
    "rock": """ice_arch ice_front ice_rubble lava_caldera lava_ridge medina_shingle norway_banka norway_bankb norway_bankc norway_icefall
        ocean_buttress ocean_spire oceanpass_chimney oceanpass_ventfield orbital_debris runoff_alien_crystal runoff_alien_shards
        runoff_ice_chunks runoff_ice_clods runoff_ice_icicles runoff_ice_slabs runoff_ice_snowpile runoff_lava_ash runoff_lava_crack
        runoff_lava_ember runoff_lava_pumice runoff_lava_slag runoff_lava_tongue runoff_lava_vent wasteland_butte wasteland_mesa
        wasteland_ridgeback wasteland_scree""",
    "building": "amalfi_shrine amalfi_terrazza halong_shrine medina_adobe rossbach-upper-terminal",
    # Rails, fences and walls.
    "barrier": """alpine_fence amalfi_macera amalfi_rail barriers bridge_concrete bridge_steel bridge_steel_red bridge_wood
        grandprix_fence grandprix_fencelong grandprix_rail grandprix_raillong grandprix_tyres grandprix_tyreslong grandprix_wall
        grandprix_wallad grandprix_walllong halong_fence halong_rail norway_parapet norway_rail norway_raillong rail_panel rail_twin
        redwood_barrier redwood_rail redwood_raillong rrgate rrgate_eu rrgate_eu_l rrgate_l streets_alpine streets_favelas streets_morocco
        touge_frame touge_framelong touge_rail touge_raillong touge_wall touge_walllong""",
    "sign": """alpine_signpost amalfi_milestone at-town-sign beco_board fuel_sign giveway grandprix_ad grandprix_b grandprix_c
        halong_milestone medina_turnleft medina_turnright medina_waystone norway_signharbour norway_signisland norway_signlight
        norway_signnorth park-sign-directions park-sign-map park-sign-nature redwood_life_neon redwood_life_signburn redwood_life_signcamp
        redwood_life_signelk redwood_life_signgifts redwood_life_signpond rrcross rrcross_eu rrflash rrflash_eu sign-guidepost sign-site-map
        sign-visitor-info signal speedk stop touge_bend touge_left touge_limit touge_oden touge_pass touge_rest touge_right touge_soba""",
    "light": """amalfi_lamp amalfi_luminaria amalfi_tunnellamp floodlight halong_lamp halong_tunnellamp lamp lamp_twin lamp_wing medina_lantern
        norway_lamppost polelamp runoff_ice_beacon sodium streetlight streets_medina_post streets_rio_post streets_sconce streets_work
        touge_lantern touge_pole""",
    # Start gates, pits and stands.
    "race": """alien alpine_gate alpine_grandstand alpine_pitlane alpine_pitstand alpine_pitwall amalfi_grandstand
        amalfi_timing beco_gantry beco_grandstand beco_pier grandprix_bleachers grandprix_gate_finish
        grandprix_gate_start grandprix_grandstand grandprix_marshal grandprix_pitlane grandprix_pitstand grandprix_pitwall grandstand
        halong_grandstand halong_timing medina_grandstand medina_racegate norway_gate_finish norway_gate_start
        norway_grandstand norway_pitlane norway_pitstand norway_pitwall pitlane pitwall redwood_gate_finish
        redwood_gate_start redwood_grandstand redwood_pitlane redwood_pitstand redwood_pitwall touge_gatepost touge_gatespan
        touge_grandstand wasteland_gate""",
    # Bridges, tunnels with their fans, and piers.
    "structure": """amalfi_pier fan halong_pier jet norway_quay oceanpass_bow oceanpass_frames oceanpass_lock oceanpass_pod
        oceanpass_reefarch oceanpass_rockgate overhead_express overhead_market portal redwood_life_bent redwood_life_column
        redwood_life_cover redwood_life_portal redwood_life_rib redwood_life_span redwood_life_spanstone tunnel tunnel_lit""",
    # Cut poles, not the plant.
    "prop": "runoff_jungle_bamboo",
}
SHELF = {name: category for category, names in _NAMES.items() for name in names.split()}


def entry(builtin):
    """The name in SHELF that holds for a shipped object, None where its package's category does. builtin: that field of its asset. Pure."""
    name = builtin["name"]
    song = name.startswith("song_")
    name = re.sub(r"_?\d+$", "", name.removeprefix("song_"))
    if name in SHELF:
        return name
    kit = Path(builtin.get("source", "")).stem
    return kit if song and kit in SHELF else None


def shelf(asset):
    """The category that the Library shows a shipped asset in. Pure."""
    return SHELF.get(entry(asset["builtin"]), asset["category"])
