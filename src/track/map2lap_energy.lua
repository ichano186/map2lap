-- Each landscape reads the same playback clock but keeps its own curve, idle level and Shuffle selection.
local clock = ac.connect({ac.StructItem.key('M2LCanyonSongTime2'), position=ac.StructItem.float(), song=ac.StructItem.float(),
  upcoming=ac.StructItem.float(), active=ac.StructItem.boolean()}, false, ac.SharedNamespace.TrackScript)

return function(original, idle, loop)
  local music, song = original, 0
  return function()
    local current = clock.song or 0
    if current ~= song then
      song, music = current, original
      if song > 0 then music = JSON.parse(io.load(io.relative('map2lap_shuffle/'..song..'.json')) or '{}') end
    end
    local list, dt = music and music.energy, music and (music.energy_dt or music.window_dt)
    if not clock.active or not list or #list == 0 or not dt or dt <= 0 then return idle end
    local t = math.max(0, clock.position)
    if loop and not music.bass and music.duration and music.duration > 0 then t = t%music.duration end
    local at = t/dt
    local i = math.min(#list, 1+math.floor(at))
    return math.max(0, math.min(1, math.lerp(list[i], list[math.min(#list,i+1)], at%1)))
  end
end
