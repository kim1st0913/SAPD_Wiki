"""A2A v1 HTTP+JSON outbound only, pinned to this lab's own synthetic peer."""

from __future__ import annotations

import http.client
import re

import rfc8785

from .loopback_peer import LoopbackPeer
from .models import A2A, MAX_RESULT, JobError, ProtocolViolation, UnknownDelivery, decode, digest


class A2AClient:
    def __init__(self, peer):
        if type(peer) is not LoopbackPeer:
            raise ValueError("Only the built-in loopback fixture can be paired")
        self.port, self.pin = peer.port, peer.card_hash
        self.profile = {"id": "a2a-loopback", "protocol": "A2A 1.0 HTTP+JSON",
                        "model": "fixture", "recipient": "isolated-loopback", "version": self.pin,
                        "scenario": peer.scenario}

    def _request(self, path, data=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        headers = {"A2A-Version": "1.0"}
        body = None
        if data is not None:
            headers["Content-Type"] = "application/a2a+json"
            body = rfc8785.dumps(data)
        try:
            connection.request("POST" if body else "GET", path, body=body, headers=headers)
            response = connection.getresponse()
            if 300 <= response.status < 400:
                raise ProtocolViolation()
            if response.status != 200:
                raise UnknownDelivery()
            raw = response.read(MAX_RESULT + 1)
            if (len(raw) > MAX_RESULT or response.getheader("Content-Type") not in
                    ("application/a2a+json", "application/json")):
                raise ProtocolViolation()
            return decode(raw)
        except (OSError, http.client.HTTPException) as exc:
            raise UnknownDelivery() from exc
        finally:
            connection.close()

    def _verify_card(self):
        card = self._request("/.well-known/agent-card.json")
        if (digest(card) != self.pin or card["supportedInterfaces"] != [{
                "url": f"http://127.0.0.1:{self.port}/fixture", "protocolBinding": "HTTP+JSON",
                "protocolVersion": "1.0"}] or {s["id"] for s in card["skills"]} != {"evidence"}):
            raise ProtocolViolation()

    @staticmethod
    def _identity(task):
        if not all(isinstance(task[k], str) and re.fullmatch("[a-f0-9]{32}", task[k])
                   for k in ("id", "contextId")):
            raise ProtocolViolation()
        return {"id": task["id"], "context": task["contextId"]}

    @staticmethod
    def _parts(parts):
        if not isinstance(parts, list) or len(parts) != 1 or set(parts[0]) != {"text"}:
            raise ProtocolViolation()
        return decode(parts[0]["text"].encode())

    def _send(self, message_id, content, remote=None):
        message = {"messageId": message_id, "role": "ROLE_USER",
                   "parts": [{"text": rfc8785.dumps(content).decode()}]}
        if remote:
            message.update(taskId=remote["id"], contextId=remote["context"])
        return self._request("/fixture/message:send", {
            "message": message, "configuration": {"returnImmediately": True, "historyLength": 0},
        })

    def start(self, job, service, stopping):
        if stopping.is_set():
            return "cancelled", "NOT_DISPATCHED", None
        self._verify_card()
        if not service.authorized(job) or stopping.is_set():
            return "cancelled", "NOT_DISPATCHED", None
        reply = self._send(job["message_id"], job["manifest"]["preview"])
        if set(reply) == {"message"}:
            msg = reply["message"]
            if (msg["role"] != "ROLE_AGENT" or set(msg) != {"messageId", "role", "parts"}
                    or not isinstance(msg["messageId"], str) or not msg["messageId"].strip()):
                raise ProtocolViolation()
            return "pending_review", "A2A_MESSAGE", self._parts(msg["parts"])
        if set(reply) != {"task"}:
            raise ProtocolViolation()
        remote = self._identity(reply["task"])
        service.bind(job, remote)
        return self._poll(job, service, stopping, remote, reply["task"], recovery=False)

    def reconcile(self, job, service, stopping):
        if stopping.is_set():
            raise UnknownDelivery()
        try:
            remote = service.reconciliation_target(job)
        except JobError as exc:
            if exc.code == "STALE_ATTEMPT":
                raise
            return "unknown", exc.code, None
        self._verify_card()
        return self._poll(job, service, stopping, remote, None, recovery=True)

    def _poll(self, job, service, stopping, remote, task, *, recovery):
        path = "/fixture/tasks/" + remote["id"]
        cancelled = False
        delay = .05
        while not stopping.is_set() and service.clock() < job["expires_at"]:
            current = service.snapshot(job)
            if current["cancelled_by_user"] and not cancelled and not recovery:
                cancelled = True
                try:
                    ack = self._request(path + ":cancel", {})
                    if self._identity(ack) != remote:
                        raise ProtocolViolation()
                except UnknownDelivery:
                    pass
                task = None  # A cancellation request is not a terminal receipt.
            if task is None:
                for i in range(3):
                    try:
                        # Authorization can lapse during card verification or retry backoff.
                        service.check_continuation(job, A2A, remote)
                        task = self._request(path + "?historyLength=0")
                        break
                    except UnknownDelivery:
                        if i == 2 or stopping.wait(.05 * 2**i):
                            raise
            if self._identity(task) != remote:
                raise ProtocolViolation()
            state = task["status"]["state"]
            needs_input = state in ("TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED")
            if recovery and (needs_input or state in ("TASK_STATE_WORKING", "TASK_STATE_SUBMITTED")):
                if stopping.is_set():
                    raise UnknownDelivery()
                resumed = service.reattach(job, remote, needs_input=needs_input)
                if resumed is None:
                    return "unknown", "RECOVERY_UNCONFIRMED", None
                # This is the original attempt, with the same task and context.
                # Fence the read ticket before allowing a fresh user decision.
                job.clear()
                job.update(resumed)
                recovery = False
            if state == "TASK_STATE_COMPLETED":
                if len(task["artifacts"]) != 1 or set(task["artifacts"][0]) != {"artifactId", "parts"}:
                    raise ProtocolViolation()
                return "pending_review", "A2A_COMPLETED", self._parts(task["artifacts"][0]["parts"])
            if state in ("TASK_STATE_FAILED", "TASK_STATE_REJECTED", "TASK_STATE_CANCELED"):
                return ({"TASK_STATE_FAILED": "failed", "TASK_STATE_REJECTED": "rejected",
                         "TASK_STATE_CANCELED": "cancelled"}[state], state, None)
            if needs_input:
                if cancelled or job.get("supplement_id"):
                    raise UnknownDelivery()
                proof = job["manifest"]["preview"]["evidence"][0]
                need_auth = state == "TASK_STATE_AUTH_REQUIRED"
                options = [] if need_auth else [{"choice": "provide", "input_id": proof["id"]}]
                service.waiting(job, "auth" if need_auth else "evidence", options)
                while not stopping.wait(.04) and service.clock() < job["expires_at"]:
                    updated = service.snapshot(job)
                    if updated["cancelled_by_user"]:
                        break
                    if updated["answer"] and not need_auth:
                        service.check_continuation(job, A2A, remote)
                        self._verify_card()
                        mid = service.reserve_supplement(job)
                        if mid and not stopping.is_set():
                            job["supplement_id"] = mid
                            reply = self._send(mid, proof, remote)
                            if set(reply) != {"task"}:
                                raise ProtocolViolation()
                            task = reply["task"]
                        break
                continue
            if state not in ("TASK_STATE_WORKING", "TASK_STATE_SUBMITTED"):
                raise ProtocolViolation()
            task = None
            stopping.wait(delay)
            delay = min(.4, delay * 2)  # Deliberately short timings for the synthetic peer.
        raise UnknownDelivery()
