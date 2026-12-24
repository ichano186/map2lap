"""map2lap_respawn.lua: the car goes back along its own trail after a rollover, and only where it may."""
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
HOST = (Path(__file__).with_name("respawn.lua")).read_text(encoding="utf-8")
SCRIPT = ROOT / "src/track/map2lap_respawn.lua"


@unittest.skipUnless(shutil.which("luajit"), "Optional LuaJIT test runtime")
class RespawnTest(unittest.TestCase):
    def play(self, code, before=""):
        """Run code after the script has started on the host of respawn.lua; before sets up the track or race.ini."""
        done = subprocess.run(["luajit", "-", str(SCRIPT)], input=f"{before}\n{HOST}\n{code}\n", text=True,
                              encoding="utf-8", capture_output=True)
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_three_seconds_on_the_roof_and_not_less(self):
        self.play("""
            start(); drive(100); roof(); wait(2.9); assert(#moves==0)
            wheels(2); frame(); wheels(0); wait(2.9); assert(#moves==0, 'two loaded wheels start the time again')
            wheels(1); wait(.2); assert(#moves==1 and messages[1]=='Back on the road' and #logs==1)
            wait(5); assert(#moves==1, 'the car stands, nothing more to do')
        """)
        self.play("late = 4; start(); drive(200); roof(); wait(6); assert(#moves==1 and #logs==1, 'the move shows late')")

    def test_thirty_metres_back_with_the_former_heading(self):
        self.play("""
            start(); drive(100); roof(); wait(3.2)
            near(car.position.z, -70, 5.5); assert(car.look.z==-1 and car.look.x==0)
        """)

    def test_along_the_trail_and_not_to_the_nearest_place(self):
        # Up a hairpin: the road just driven lies 8 m lower and beside the car, the way back leads round the bend.
        self.play("""
            start(); drive(100)
            put(10, 8, car.position.z-6); car.look = vec3(0, 0, 1); drive(20)
            local z = car.position.z
            press(); assert(#moves==1 and car.position.y==0, 'around the bend')
            near(car.position.z, -85, 6); assert(car.look.z==-1)      -- (20 m up here, the rest below)
        """)

    def test_a_second_press_goes_further_back(self):
        self.play("""
            start(); drive(200); press(); local first = car.position.z; press()
            near(car.position.z-first, 30, 5.5); assert(#moves==2)
            reports = 2; press(); near(car.position.z-first, 60, 6)
        """)

    def test_a_fall_does_not_count_as_driven(self):
        self.play("""
            start(); drive(100); local edge = car.position.z
            put(0, -40, edge-20); drive(6)
            press(); near(car.position.y, 0); near(car.position.z-edge, 25, 5.5)
        """)

    def test_missing_ground_takes_an_older_place(self):
        self.play("""
            start(); drive(150); ground = function(p) return p.z>-60 end
            press(); near(car.position.z, -57, 3.5)
            ground = function() return false end; press(); assert(#moves==1)
        """)

    def test_nowhere_to_go(self):
        self.play("""
            start(); press(); assert(#moves==0 and messages[1]=='No road to go back to yet' and #messages==1)
            drive(20); roof(); wait(6); assert(#moves==0 and #messages==1, 'quiet without a press')
        """)

    def test_places_only_where_it_drives_cleanly(self):
        for name, case in dict(
                grass="surface('GRASS'); drive(60)", slide="drive(60, 15)", three_wheels="wheels(3); drive(60); wheels(4)",
                reversing="car.look = vec3(0, 0, 1); drive(40, 180); car.look = vec3(0, 0, -1)",
                bank="car.up = vec3(.5, .866, 0); drive(60); upright()").items():
            with self.subTest(name):
                self.play(f"start(); drive(60); {case}; press(); near(car.position.z, -30, 6)")

    def test_driving_a_little_askew_is_clean(self):
        self.play("start(); drive(60); drive(60, 8); press(); near(car.position.z, -90, 6)")

    def test_kerbs_and_the_pit_lane_are_road(self):
        for key in ("KERB", "PIT"):
            with self.subTest(key):
                self.play(f"start(); surface('{key}'); drive(100); press(); near(car.position.z, -70, 6)")

    def test_surfaces_go_by_their_key(self):
        self.play("start(); surface('ROAD'); drive(100); press(); assert(#moves==1)",
                  before="surfaces = {'GRASS', 'GRAVEL', 'ROAD'}")

    def test_gravel_is_road_in_an_area_or_within_the_line(self):
        drive = "start(); surface('GRAVEL'); put({x}, 0, 0); drive(100); press(); assert(#moves=={n})"
        for name, before, x, n in (("area", "built = {area={1, 2, 3, 4}}", 0, 1), ("route without a line", "built = {}", 0, 0),
                                   ("no map2lap.json", "", 0, 0), ("on the line", "line = true", 3, 1),
                                   ("beside the line", "line = true", 5, 0)):
            with self.subTest(name):
                self.play(drive.format(x=x, n=n), before=before)

    def test_a_foreign_jump_and_a_session_start_empty_the_trail(self):
        self.play("start(); drive(100); teleport(500, 0, 500); press(); assert(#moves==0)")
        self.play("start(); drive(100); restart(); press(); assert(#moves==0)")

    def test_the_own_jump_keeps_the_trail(self):
        self.play("""
            reports = 2; start(); drive(200); press(); wait(1); press(); assert(#moves==2)
            wait(.6); teleport(0, 0, 0); press(); assert(#moves==2, 'the pits right after a return')
        """)

    def test_the_fuel_stays(self):
        self.play("""
            start(); drive(200); car.fuel = 12.5; press(); assert(car.fuel==12.5)
            late = 3; keyDown = true; frame(); press(); wait(.2); assert(#logs==3 and car.fuel==12.5, 'pressed twice at once')
        """)

    def test_nothing_in_a_replay_the_pause_the_menu_and_the_results(self):
        for state in ("isReplayActive", "isPaused", "isInMainMenu", "isLookingAtSessionResults"):
            with self.subTest(state):
                self.play(f"""
                    start(); drive(100); roof(); wait(2)
                    sim.{state} = true; if sim.isPaused then sim.dt = 0 end
                    wait(4); press(); shared.presses = shared.presses+1; frame()
                    assert(#moves==0 and shared.ready, 'ready stays')
                    sim.{state}, sim.dt = false, 1/FPS
                    wait(.9); assert(#moves==0, 'the time stood still and the presses are gone')
                    wait(.3); assert(#moves==1)
                """)

    def test_other_sessions_are_left_alone(self):
        for name, state in dict(race="sim.raceSessionType = 3", hotlap="sim.raceSessionType = 4", online="sim.isOnlineRace = true",
                                replay="sim.isReplayOnlyMode = true", permission="allowed = false").items():
            with self.subTest(name):
                self.play(f"start(); assert(shared.ready); drive(100); {state}; roof(); wait(4); press()\n"
                          "assert(#moves==0 and #messages==0 and not shared.ready)")

    def test_a_recording_and_the_bench_are_left_alone(self):
        for key in ("__MAP2LAP_RECORDING", "__MAP2LAP_BENCH"):
            with self.subTest(key):
                self.play("start(); drive(100); roof(); wait(4); press(); assert(#moves==0 and not shared.ready)",
                          before=f"race = {{{key}='token'}}")

    def test_the_apps_switch_and_button(self):
        self.play("""
            start(); shared.off = true; drive(100); roof(); wait(4); assert(#moves==0)
            press(); assert(#moves==1, 'the key works without the automatic return')
            drive(60); shared.presses = shared.presses+1; frame(); wait(1); assert(#moves==2, 'once for each press')
        """)
        self.play("start(); drive(100); wait(1); assert(#moves==0)")

    def test_presses_from_before_the_script_do_not_count(self):
        self.play("shared.presses = 7; start(); drive(100); assert(#moves==0 and #messages==0)")

    def test_a_long_drive_keeps_the_last_three_hundred_metres(self):
        self.play("""
            start(); drive(1000); for _ = 1, 20 do press() end
            near(car.position.z, -715, 16); assert(messages[#messages]=='No road to go back to yet')
        """)


if __name__ == "__main__":
    unittest.main()
