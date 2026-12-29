"""ACP v1 stdio client for one pinned synthetic peer. No configurable command."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
import queue
import subprocess
import sys
import tempfile
import threading
import time

import rfc8785

from .models import ACP, MAX_RESULT, ProtocolViolation, UnknownDelivery, decode

PIN = "ed459d8fa58171eda5e615c978733484c76dccd46808c43971ebf3fef7b2e48f"
SCENARIOS = {"normal", "permission", "hold", "late", "drop", "bad_ref"}


class _Wire:
    def __init__(self, child):
        self.child = child
        self.frames = queue.Queue(maxsize=32)
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()

    def _read(self):
        while True:
            raw = self.child.stdout.readline(MAX_RESULT + 1)
            try:
                self.frames.put(raw, timeout=1)
            except queue.Full:
                return
            if not raw or len(raw) > MAX_RESULT:
                return

    def send(self, **fields):
        self.child.stdin.write(rfc8785.dumps({"jsonrpc": "2.0", **fields}) + b"\n")
        self.child.stdin.flush()

    def read(self, timeout):
        try:
            raw = self.frames.get(timeout=timeout)
        except queue.Empty:
            return None
        if not raw:
            raise UnknownDelivery()
        if not raw.endswith(b"\n") or len(raw) > MAX_RESULT:
            raise ProtocolViolation()
        frame = decode(raw)
        if frame.get("jsonrpc") != "2.0" or "error" in frame:
            raise ProtocolViolation()
        return frame

    def request(self, request_id, method, params):
        self.send(id=request_id, method=method, params=params)
        response = self.read(10)
        if (not response or type(response.get("id")) is not int or response["id"] != request_id
                or "method" in response
                or not isinstance(response.get("result"), dict)):
            raise ProtocolViolation()
        return response["result"]


class AcpClient:
    def __init__(self, root, scenario="normal"):
        if scenario not in SCENARIOS:
            raise ValueError("Unknown ACP fixture")
        self.root, self.scenario = root, scenario
        self.profile = {"id": "acp-local", "protocol": "ACP v1", "model": "fixture",
                        "recipient": "offline-stdio", "version": PIN, "scenario": scenario}
        self.isolation = self.last_pid = None
        self.launches = self.denials = self.cancellations = 0

    def start(self, job, service, stopping):
        if stopping.is_set():
            return "cancelled", "NOT_DISPATCHED", None
        source = Path(__file__).with_name("_fixture_acp.py").read_bytes().replace(b"\r\n", b"\n")
        if hashlib.sha256(source).hexdigest() != PIN:
            return "failed", "ADAPTER_CHANGED", None
        with tempfile.TemporaryDirectory(dir=self.root, prefix="acp-") as directory:
            cwd = str(Path(directory).resolve())
            env = {"HOME": cwd, "TMPDIR": cwd, "LANG": "C"}
            if os.name == "nt":
                env["SYSTEMROOT"] = os.environ["SYSTEMROOT"]
            child = subprocess.Popen([sys.executable, "-IBS", "-c", source.decode(), self.scenario],
                                     cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.DEVNULL, close_fds=True, start_new_session=True)
            self.last_pid = child.pid
            self.launches += 1
            wire = _Wire(child)
            try:
                initial = wire.request(1, "initialize", {"protocolVersion": 1, "clientCapabilities": {}})
                if (type(initial.get("protocolVersion")) is not int or initial["protocolVersion"] != 1
                        or initial.get("authMethods") != []
                        or initial.get("agentCapabilities") != {"loadSession": False}
                        or initial["agentInfo"]["name"] != "sapd-fixture"):
                    raise ProtocolViolation()
                self.isolation = initial["agentInfo"]["version"]
                sid = wire.request(2, "session/new", {"cwd": cwd, "mcpServers": []})["sessionId"]
                if not isinstance(sid, str) or not sid or len(sid) > 128:
                    raise ProtocolViolation()
                if not service.authorized(job) or stopping.is_set():
                    return "cancelled", "NOT_DISPATCHED", None
                prompt = rfc8785.dumps(job["manifest"]["preview"]).decode()
                wire.send(id=3, method="session/prompt", params={
                    "sessionId": sid, "prompt": [{"type": "text", "text": prompt}]})
                service.bind(job, {"id": sid})
                return self._turn(wire, sid, job, service, stopping)
            finally:
                child.stdin.close()
                if child.poll() is None:
                    try:
                        child.wait(timeout=0.3)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait(timeout=2)
                wire.reader.join(timeout=1)
                child.stdout.close()

    def _turn(self, wire, sid, job, service, stopping):
        chunks, pending, cancelled = bytearray(), {}, None
        deadline = time.monotonic() + 60
        while True:
            snapshot = service.snapshot(job)
            now = time.monotonic()
            # The journal switches back to running as soon as the user decides.
            # Pause the idle timer until that decision has also reached the wire.
            if cancelled is None and (snapshot["cancelled_by_user"] or stopping.is_set()
                                      or service.clock() >= job["expires_at"]
                                      or (not pending and now >= deadline)):
                wire.send(method="session/cancel", params={"sessionId": sid})
                self.cancellations += 1
                cancelled = now
                for rid in pending:
                    wire.send(id=rid, result={"outcome": {"outcome": "cancelled"}})
                pending.clear()
            if cancelled is not None and now - cancelled > 5:
                raise UnknownDelivery()
            if pending and snapshot["answer"] and cancelled is None:
                rid, option = pending.popitem()
                answer = service.check_continuation(job, ACP, {"id": sid})
                if answer != {"choice": "reject_once", "option_id": option}:
                    raise ProtocolViolation()
                wire.send(id=rid, result={"outcome": {"outcome": "selected", "optionId": option}})
                self.denials += 1
                deadline = time.monotonic() + 60
            frame = wire.read(0.04)
            if frame is None:
                continue
            deadline = now + 60
            method = frame.get("method")
            if method is None:
                if type(frame.get("id")) is not int or frame["id"] != 3 or pending:
                    raise ProtocolViolation()
                stop = frame["result"]["stopReason"]
                if stop == "cancelled":
                    return "cancelled", "ACP_CANCELLED", None
                if stop != "end_turn":
                    return "failed", "ACP_INCOMPLETE", None
                if cancelled is not None:
                    return "quarantined", "LATE_AFTER_CANCEL", None
                return "pending_review", "ACP_END_TURN", decode(chunks)
            params = frame.get("params", {})
            if params.get("sessionId") != sid:
                raise ProtocolViolation()
            if method == "session/update" and "id" not in frame:
                update = params["update"]
                if update["sessionUpdate"] == "agent_message_chunk":
                    if update["content"]["type"] != "text":
                        raise ProtocolViolation()
                    chunks.extend(update["content"]["text"].encode())
                    if len(chunks) > MAX_RESULT:
                        raise ProtocolViolation()
                elif update["sessionUpdate"] not in ("agent_thought_chunk", "tool_call", "tool_call_update"):
                    raise ProtocolViolation()
            elif method == "session/request_permission" and type(frame.get("id")) in (int, str):
                rid = frame["id"]
                ids = [o["optionId"] for o in params["options"]]
                if (not all(isinstance(key, str) and key.strip() for key in ids)
                        or len(ids) != len(set(ids))):
                    raise ProtocolViolation()
                choices = [o["optionId"] for o in params["options"] if o["kind"] == "reject_once"]
                if cancelled is not None:
                    wire.send(id=rid, result={"outcome": {"outcome": "cancelled"}})
                elif len(choices) != 1 or pending:
                    wire.send(method="session/cancel", params={"sessionId": sid})
                    for key in [*pending, rid]:
                        wire.send(id=key, result={"outcome": {"outcome": "cancelled"}})
                    pending.clear()
                    cancelled = now
                elif self.scenario == "permission":
                    pending[rid] = choices[0]
                    service.waiting(job, "permission", [{"choice": "reject_once", "option_id": choices[0]}])
                else:
                    wire.send(id=rid, result={"outcome": {"outcome": "selected", "optionId": choices[0]}})
                    self.denials += 1
            else:
                raise ProtocolViolation()
