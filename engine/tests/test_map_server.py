"""Settings, "Map data server": the choice is saved, checked, and reaches the route preview and the builds."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(REPO / "src"), str(REPO / "engine")]
import server
import overture
from app import settings, system


class MapServerTest(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.object(settings, "FILE", str(root / "settings.json")))
        self.enterContext(mock.patch.object(system, "steam_libraries", return_value=[]))
        self.enterContext(mock.patch.dict(os.environ))
        os.environ.pop(overture.SERVER_ENV, None)

    def post(self, body):
        handler = object.__new__(server.Handler)
        handler.command, handler.path = "POST", "/api/settings"
        handler.headers = {"Host": "localhost", "Content-Type": "application/json"}
        handler._body = lambda: body
        handler._send = mock.Mock()
        handler.do_POST()
        return handler._send.call_args.args

    def test_auto_until_chosen(self):
        self.assertEqual(settings.load()["map_server"], "auto")
        self.assertEqual(server.settings_view()["map_server"], "auto")

    def test_a_choice_is_saved_and_used_at_once(self):
        for choice in ("microsoft", "amazon", "auto"):
            status, reply = self.post({"map_server": choice})
            self.assertEqual((status, reply["map_server"]), (200, choice))
            self.assertEqual(settings.load()["map_server"], choice)
            # (this process's route preview reads it, and a build's process inherits it)
            self.assertEqual(os.environ[overture.SERVER_ENV], choice)

    def test_an_unknown_server_is_refused(self):
        self.post({"map_server": "microsoft"})
        for bad in ("google", None, 1, ["amazon"]):
            self.assertEqual(self.post({"map_server": bad})[0], 400)
        self.assertEqual(settings.load()["map_server"], "microsoft")

    def test_a_settings_file_edited_by_hand_means_auto(self):
        for bad in (None, 5, "google"):
            settings.save({"map_server": bad})
            settings.use_map_server()
            self.assertEqual((os.environ[overture.SERVER_ENV], server.settings_view()["map_server"]), ("auto", "auto"))

    def test_the_page_offers_what_the_engine_knows(self):
        self.assertEqual(settings.MAP_SERVERS, ("auto", *overture.SERVERS))
        self.assertEqual(settings.MAP_SERVER_ENV, overture.SERVER_ENV)


if __name__ == "__main__":
    unittest.main()
