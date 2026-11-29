from http.client import HTTPResponse
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

from brackenreach.app import GAME_CLIENT_HEADER, GAME_CLIENT_VALUE, MAX_BODY, Campaigns, Handler
from brackenreach.narrator import Narrator


class MemoryConnection:
    def __init__(self, incoming):
        self.input = BytesIO(incoming)
        self.output = bytearray()

    def settimeout(self, timeout):
        pass

    def makefile(self, mode, *args):
        return self.input

    def sendall(self, data):
        self.output.extend(data)


class LocalHttpTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        campaigns = Campaigns(Path(work.name) / "campaigns.sqlite3", Narrator())
        self.server = SimpleNamespace(server_port=8765, campaigns=campaigns)
        self.origin = "http://127.0.0.1:8765"
        self.game_headers = {GAME_CLIENT_HEADER: GAME_CLIENT_VALUE, "Sec-Fetch-Site": "same-origin"}

    def request(self, method, path, body=None, headers=None):
        request_headers = {"Host": "127.0.0.1:8765", **(headers or {})}
        if body is not None:
            body = body.encode() if isinstance(body, str) else body
            request_headers.setdefault("Content-Length", str(len(body)))
        lines = [f"{method} {path} HTTP/1.1", *(f"{key}: {value}" for key, value in request_headers.items())]
        incoming = "\r\n".join(lines).encode() + b"\r\n\r\n" + (body or b"")
        connection = MemoryConnection(incoming)
        Handler(connection, ("127.0.0.1", 1), self.server)
        with HTTPResponse(MemoryConnection(connection.output)) as response:
            response.begin()
            return response.status, response.headers, response.read()

    def post(self, path, data):
        return self.request("POST", path, json.dumps(data), {
            **self.game_headers, "Origin": self.origin, "Content-Type": "application/json",
        })

    def test_local_browser_can_create_play_and_ask_the_guide(self):
        status, headers, _ = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cross-Origin-Resource-Policy"], "same-origin")

        status, headers, body = self.post("/api/campaigns", {"hero": "Boundary Test"})
        self.assertEqual(status, 201)
        self.assertEqual(headers["Cache-Control"], "no-store")
        campaign_path = f"/api/campaigns/{json.loads(body)['id']}"

        status, _, body = self.post(f"{campaign_path}/turns", {
            "action": "Talk to Mara about Oren", "version": 0, "request_id": "first-turn",
        })
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["version"], 1)
        self.assertEqual(self.post(f"{campaign_path}/coach", {"question": "rules"})[0], 200)
        self.assertEqual(self.request("GET", campaign_path, headers=self.game_headers)[0], 200)

    def test_api_enforces_own_origin_client_and_host_boundaries(self):
        path = "/api/campaigns"
        self.assertEqual(self.request("GET", path)[0], 403)
        self.assertEqual(self.request("GET", path, headers={**self.game_headers, "Host": "example.invalid"})[0], 403)
        self.assertEqual(self.request("GET", path, headers={**self.game_headers, "Sec-Fetch-Site": "cross-site"})[0], 403)
        self.assertEqual(self.request("POST", path, "{}", {
            **self.game_headers, "Origin": "https://example.invalid", "Content-Type": "application/json",
        })[0], 403)
        self.assertEqual(self.server.campaigns.list()["campaigns"], [])

    def test_api_limits_json_body_and_does_not_serve_database_file(self):
        path = "/api/campaigns"
        status, _, _ = self.request("POST", path, b"\x00" * (MAX_BODY + 1), {
            **self.game_headers, "Content-Type": "application/json",
        })
        self.assertEqual(status, 413)
        status, _, _ = self.request("POST", path, b"{}", {
            **self.game_headers, "Content-Type": "text/plain",
        })
        self.assertEqual(status, 415)
        self.assertEqual(self.request("GET", "/data/campaigns.sqlite3")[0], 404)
        self.assertEqual(self.server.campaigns.list()["campaigns"], [])
