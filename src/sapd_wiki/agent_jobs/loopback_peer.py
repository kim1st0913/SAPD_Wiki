"""Bound, local A2A fixture. No generic proxy, callbacks, remote targets or persistent artifacts."""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
import socket
import threading
import time

from .models import MAX_RESULT, decode, digest, uid


class LoopbackPeer:
    def __init__(self, scenario="normal"):
        if scenario not in {"normal", "direct", "hold", "drop", "read_drop", "read_drop_input", "late", "bad_ref", "input", "auth",
                            "supplement_drop", "bad_context", "bad_card", "bad_state", "attachment", "failed", "rejected"}:
            raise ValueError("Unknown A2A fixture")
        self.scenario = scenario
        self.tasks = {}
        self.counts = dict(card=0, send=0, get=0, cancel=0)
        self._lock = threading.Lock()
        peer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def _serve(self):
                try:
                    if (self.headers.get("Host") != f"127.0.0.1:{peer.port}"
                            or self.headers.get("A2A-Version") != "1.0"
                            or any(k in self.headers for k in ("Authorization", "Cookie", "X-SAPD-Session-Token"))):
                        raise ValueError()
                    data = None
                    if self.command == "POST":
                        size = int(self.headers.get("Content-Length", -1))
                        if not 0 < size <= MAX_RESULT or self.headers.get("Content-Type") != "application/a2a+json":
                            raise ValueError()
                        data = decode(self.rfile.read(size))
                    with peer._lock:
                        result = peer.respond(self.path, data)
                    if result is None:
                        self.close_connection = True
                        self.connection.shutdown(socket.SHUT_RDWR)
                        return
                    raw = json.dumps(result).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/a2a+json")
                    self.send_header("Content-Length", str(len(raw)))
                    self.end_headers()
                    self.wfile.write(raw)
                except (ValueError, TypeError, KeyError, IndexError):
                    self.send_error(400)

            do_GET = do_POST = _serve

        self._server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self._server.server_port
        self.card = {"name": "SAPD synthetic peer", "version": uid(), "description": "Loopback fixture",
                     "supportedInterfaces": [{"url": f"http://127.0.0.1:{self.port}/fixture",
                                              "protocolBinding": "HTTP+JSON", "protocolVersion": "1.0"}],
                     "skills": [{"id": "evidence", "name": "Evidence", "description": "Synthetic only",
                                 "tags": ["fixture"]}], "capabilities": {},
                     "defaultInputModes": ["text/plain"], "defaultOutputModes": ["text/plain"]}
        self.card_hash = digest(self.card)
        self._thread = threading.Thread(target=self._server.serve_forever, args=(.05,), daemon=True)
        self._thread.start()

    def close(self):
        self._server.shutdown()
        self._server.server_close()
        self._thread.join(timeout=2)

    def complete(self):
        with self._lock:
            for task in self.tasks.values():
                if task["state"] == "WORKING":
                    task["state"] = "COMPLETED"

    def _status(self, task):
        if (self.scenario not in ("hold", "late") and task["state"] == "WORKING"
                and time.monotonic() - task["start"] >= 1):
            task["state"] = "COMPLETED"
        reply = {"id": task["id"], "contextId": task["contextId"],
                 "status": {"state": "TASK_STATE_" + task["state"]}}
        if task["state"] == "COMPLETED":
            parts = [{"text": task["body"]}]
            if self.scenario == "attachment":
                parts.append({"url": "https://invalid.example/"})
            reply["artifacts"] = [{"artifactId": "synthetic", "parts": parts}]
        return reply

    def respond(self, path, data):
        if path == "/.well-known/agent-card.json" and data is None:
            self.counts["card"] += 1
            return {**self.card, "version": "unapproved"} if self.scenario == "bad_card" else self.card
        if path == "/fixture/message:send" and data is not None:
            self.counts["send"] += 1
            msg = data["message"]
            if (set(data) != {"message", "configuration"} or msg["role"] != "ROLE_USER"
                    or not msg["messageId"] or data["configuration"] != {"returnImmediately": True, "historyLength": 0}):
                raise ValueError()
            if "taskId" in msg:
                t = self.tasks[msg["taskId"]]
                if t["contextId"] != msg["contextId"] or t["state"] != "INPUT_REQUIRED":
                    raise ValueError()
                if t["message"] == msg["messageId"] or decode(msg["parts"][0]["text"].encode()) != t["proof"]:
                    raise ValueError()
                t["state"] = "COMPLETED"
                if self.scenario == "supplement_drop":
                    # The remote accepted the evidence but lost its HTTP reply.
                    # The next read still sees the older input-required state.
                    t["stale_input"] = True
                    return None
                return {"task": self._status(t)}
            if set(msg) != {"messageId", "role", "parts"}:
                raise ValueError()
            preview = decode(msg["parts"][0]["text"].encode())
            proof = preview["evidence"][0]
            result = {"claims": [{"text": proof["text"], "refs": [
                "E99" if self.scenario == "bad_ref" else proof["id"]]}],
                      "limitations": ["仅供人工核对。"]}
            body = json.dumps(result, ensure_ascii=False)
            if self.scenario == "direct":
                return {"message": {"messageId": uid(), "role": "ROLE_AGENT", "parts": [{"text": body}]}}
            state = {"input": "INPUT_REQUIRED", "supplement_drop": "INPUT_REQUIRED",
                     "auth": "AUTH_REQUIRED", "failed": "FAILED",
                     "rejected": "REJECTED", "bad_state": "INVALID"}.get(self.scenario, "WORKING")
            t = {"id": uid(), "contextId": uid(), "body": body, "state": state, "proof": proof,
                 "message": msg["messageId"], "start": time.monotonic()}
            self.tasks[t["id"]] = t
            return None if self.scenario == "drop" else {"task": self._status(t)}
        match = re.fullmatch(r"/fixture/tasks/([a-f0-9]{32})(:cancel|\?historyLength=0)", path)
        if not match:
            raise ValueError()
        t = self.tasks[match[1]]
        if match[2] == ":cancel" and data == {}:
            self.counts["cancel"] += 1
            if self._status(t)["status"]["state"] not in (
                    "TASK_STATE_FAILED", "TASK_STATE_REJECTED", "TASK_STATE_COMPLETED"):
                t["state"] = "COMPLETED" if self.scenario == "late" else "CANCELED"
        elif match[2] == "?historyLength=0" and data is None:
            self.counts["get"] += 1
            if t.pop("stale_input", False):
                return self._status({**t, "state": "INPUT_REQUIRED"})
            if self.scenario in ("read_drop", "read_drop_input") and t.get("dropped_reads", 0) < 3:
                t["dropped_reads"] = t.get("dropped_reads", 0) + 1
                if self.scenario == "read_drop_input":
                    t["state"] = "INPUT_REQUIRED"
                return None
        else:
            raise ValueError()
        reply = self._status(t)
        if self.scenario == "bad_context":
            reply["contextId"] = uid()
        return reply
