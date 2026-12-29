"""Transactional approvals, guarded result handling and read-only recovery."""

from __future__ import annotations

from datetime import datetime, timezone
import json
import time

from .evidence import check_result, manifest
from .models import (
    A2A, ACP, IN_FLIGHT, TERMINAL, JobError, ProtocolViolation, actions, digest, uid, validate_request,
)


class JobService:
    def __init__(self, store, evidence, profiles, *, clock=time.time):
        self.store, self.evidence, self.profiles = store, evidence, profiles
        self.clock = clock

    def _manifest(self, db, job):
        parent = (self.store.load(db, job["parent_job_id"], job["owner"])
                  if job["parent_job_id"] else None)
        if parent and (parent["state"] != "pending_review" or parent["operation"] != "draft"
                       or parent["parent_job_id"] is not None
                       or digest(parent["result"]) != parent["result_sha256"]
                       or digest(parent["manifest"]) != parent["manifest_sha256"]
                       or not self._dispatch_matches(db, parent)):
            raise JobError("PARENT_CHANGED", 409)
        if parent:
            # A new destination needs its own approval. Do not let that bypass a
            # changed or expired source task, even through a direct API request.
            try:
                self._check(db, parent)
                check_result(parent, parent["result"])
            except (JobError, ProtocolViolation) as exc:
                raise JobError("PARENT_CHANGED", 409) from exc
        result = manifest(job, self.profiles[job["target_profile_id"]], self.evidence, parent)
        if job.get("retry_of_job_id"):
            result["retry_of_job_id"] = job["retry_of_job_id"]
        return result

    def _check(self, db, job):
        if self.clock() >= job["expires_at"]:
            raise JobError("EXPIRED", 409)
        self._check_manifest(db, job)

    def _check_manifest(self, db, job):
        if (digest(job["manifest"]) != job["manifest_sha256"]
                or digest(self._manifest(db, job)) != job["manifest_sha256"]):
            raise JobError("MANIFEST_CHANGED", 409)

    def _check_retry(self, db, job):
        # An expired preview may be replaced. An attempt that might already
        # have reached a process must never get a new dispatch through retry.
        if (job["target_profile_id"] != ACP or self.clock() < job["expires_at"]
                or job["state"] not in ("awaiting_approval", "queued", "failed")
                or job["cancelled_by_user"] or job.get("attempt_id") or job["remote"]
                or db.execute("SELECT 1 FROM dispatch WHERE id=?", (job["job_id"],)).fetchone()):
            raise JobError("RETRY_UNAVAILABLE", 409)
        if job["state"] == "failed" and not db.execute(
            "SELECT 1 FROM events WHERE id=? AND seq=? AND reason_code='EXPIRED'",
            (job["job_id"], job["revision"]),
        ).fetchone():
            raise JobError("RETRY_UNAVAILABLE", 409)
        approval = db.execute("SELECT * FROM approvals WHERE id=?", (job["job_id"],)).fetchone()
        if job["state"] == "awaiting_approval":
            if approval:
                raise JobError("APPROVAL_CONFLICT", 409)
        elif (not approval or approval["consumed_by"] is not None or approval["owner"] != job["owner"]
              or approval["digest"] != job["manifest_sha256"] or approval["expires_at"] != job["expires_at"]
              or approval["revision"] != job["manifest"]["approval_revision"]):
            raise JobError("APPROVAL_CONFLICT", 409)
        self._check_manifest(db, job)

    def _check_lookup(self, db, job):
        if (job["state"] != "unknown" or not job.get("lookup_available")
                or job["target_profile_id"] != A2A or not job["remote"]
                or job["cancelled_by_user"] or not self._dispatch_matches(db, job)):
            raise JobError("RECONCILIATION_UNAVAILABLE", 409)
        self._check(db, job)

    def _view(self, db, job, after=0):
        data = {k: job[k] for k in (
            "job_id", "revision", "state", "operation", "knowledge_version", "target_profile_id",
            "parent_job_id", "manifest_sha256", "pending", "result", "result_sha256",
        )}
        data.update(
            egress=False, expires_at=datetime.fromtimestamp(job["expires_at"], timezone.utc).isoformat(),
            preview=job["manifest"]["preview"], sources=job["manifest"]["sources"],
            target=job["manifest"]["target"], allowed_actions=actions(job["state"]),
            events=self.store.events(db, job["job_id"], after),
        )
        if job["state"] == "unknown" and job.get("lookup_available"):
            try:
                self._check_lookup(db, job)
                data["allowed_actions"] = ["reconcile"]
            except JobError as exc:
                data["blocked_reason"] = exc.code
        if job["state"] == "waiting_auth" and not job["pending"]["options"]:
            data["allowed_actions"] = ["cancel"]
        if any(action in data["allowed_actions"] for action in ("approve", "review", "input")):
            # Reopening the lab creates a fresh peer. Never offer an approval or
            # continuation that is already invalid for the current recipient.
            try:
                self._check(db, job)
                if job["state"] != "awaiting_approval" and not self._dispatch_matches(db, job):
                    raise JobError("DISPATCH_CONFLICT", 409)
                if job["state"] == "pending_review" and digest(job["result"]) != job["result_sha256"]:
                    raise JobError("RESULT_CHANGED", 409)
            except JobError as exc:
                data.update(allowed_actions=["cancel"], blocked_reason=exc.code)
        for link in ("retry_of_job_id", "retry_job_id"):
            if link in job:
                data[link] = job[link]
        if (job["target_profile_id"] == ACP and job["state"] in ("awaiting_approval", "queued", "failed")
                and self.clock() >= job["expires_at"]):
            try:
                self._check_retry(db, job)
            except JobError as exc:
                data["blocked_reason"] = exc.code
            else:
                data["blocked_reason"] = "EXPIRED"
                data["allowed_actions"] = ["retry"] + (["cancel"] if job["state"] != "failed" else [])
        return data

    def get(self, owner, job_id, after=0):
        with self.store.transaction() as db:
            return self._view(db, self.store.load(db, job_id, owner), after)

    def recent(self, owner, before=None):
        """Recover the caller's own task handles without returning evidence, prompts or results."""
        with self.store.transaction() as db:
            cutoff = None
            if before:
                anchor = db.execute("SELECT rowid FROM jobs WHERE owner=? AND id=?",
                                    (owner, before)).fetchone()
                if not anchor:
                    raise JobError("NOT_FOUND", 404)
                cutoff = anchor[0]
            rows = db.execute(
                "SELECT id AS job_id, state, revision, target AS target_profile_id, "
                "json_extract(doc, '$.operation') AS operation FROM jobs "
                "WHERE owner=? AND (? IS NULL OR rowid < ?) ORDER BY rowid DESC LIMIT 26",
                (owner, cutoff, cutoff)).fetchall()
            return {"items": [dict(row) for row in rows[:25]],
                    "next_before": rows[24]["job_id"] if len(rows) > 25 else None}

    def _prepare(self, db, owner, data, *, retry_of=None):
        parent = data.get("parent_job_id")
        job = {
            "job_id": uid(), "owner": owner, "revision": 0, "operation": data["operation"],
            "target_profile_id": data["target_profile_id"], "knowledge_version": data["knowledge_version"],
            "refs": data["refs"], "expires_at": int(self.clock()) + 600,
            "parent_job_id": parent, "parent_result_sha256": (
                self.store.load(db, parent, owner)["result_sha256"] if parent else None),
            "epoch": 0, "cancelled_by_user": False, "pending": None,
            "result": None, "result_sha256": None, "remote": None, "answer": None,
        }
        if retry_of:
            job["retry_of_job_id"] = retry_of
        job["manifest"] = self._manifest(db, job)
        job["manifest_sha256"] = digest(job["manifest"])
        self.store.transition(db, job, "awaiting_approval", "PREVIEW_READY")
        return job

    def change(self, owner, action, job_id, data):
        validate_request(action, data)
        signature = digest([action, job_id, data])
        with self.store.transaction() as db:
            row = db.execute("SELECT * FROM requests WHERE owner=? AND request_id=?",
                             (owner, data["request_id"])).fetchone()
            if row:
                if row["digest"] != signature:
                    raise JobError("IDEMPOTENCY_CONFLICT", 409)
                return row["status"], json.loads(row["receipt"])
            if action == "prepare":
                job = self._prepare(db, owner, data)
                status = 201
            else:
                job = self.store.load(db, job_id, owner)
                if job["revision"] != data["expected_revision"]:
                    raise JobError("REVISION_CONFLICT", 409)
                if action == "cancel" and job["state"] in TERMINAL | {"cancelling", "unknown"}:
                    status = 200
                elif action == "retry":
                    self._check_retry(db, job)
                    if data["manifest_sha256"] != job["manifest_sha256"]:
                        raise JobError("MANIFEST_CHANGED", 409)
                    previous = job
                    job = self._prepare(db, owner, previous, retry_of=job_id)
                    previous["retry_job_id"] = job["job_id"]
                    self.store.transition(db, previous, "expired", "REPLACEMENT_PREVIEW_CREATED")
                    status = 201
                elif action == "reconcile":
                    self._check_lookup(db, job)
                    job["lookup_available"] = False
                    self.store.transition(db, job, "reconcile_queued", "LOOKUP_REQUESTED")
                    status = 202
                elif action not in actions(job["state"]):
                    raise JobError("INVALID_STATE", 409)
                elif action == "cancel":
                    job.update(cancelled_by_user=True, pending=None, answer=None)
                    waiting = job["state"] in IN_FLIGHT
                    self.store.transition(db, job, "cancelling" if waiting else "cancelled",
                                          "CANCEL_REQUESTED" if waiting else "LOCAL_CANCELLED")
                    status = 202 if waiting else 200
                elif action == "approve":
                    self._check(db, job)
                    if job["manifest_sha256"] != data["manifest_sha256"]:
                        raise JobError("MANIFEST_CHANGED", 409)
                    db.execute("INSERT INTO approvals VALUES(?,?,?,?,?,NULL)",
                               (job_id, owner, job["revision"], data["manifest_sha256"], job["expires_at"]))
                    self.store.transition(db, job, "queued", "APPROVED")
                    status = 202
                elif action == "input":
                    self._check(db, job)
                    if not self._dispatch_matches(db, job):
                        raise JobError("DISPATCH_CONFLICT", 409)
                    pending = job["pending"]
                    proof = {k: v for k, v in pending.items() if k != "pending_digest"}
                    expected = digest([job_id, job["revision"] - 1, proof, job["expires_at"]])
                    if (pending["attempt_id"] != job["attempt_id"] or pending["pending_digest"] != expected
                            or any(pending[k] != data[k] for k in ("attempt_id", "pending_id", "pending_digest"))):
                        raise JobError("STALE_INPUT", 409)
                    chosen = {k: v for k, v in data.items()
                              if k in ("choice", "option_id", "input_id", "host_receipt_id")}
                    if chosen not in pending["options"]:
                        raise JobError("CHOICE_FORBIDDEN", 403)
                    job.update(answer=chosen, pending=None)
                    self.store.transition(db, job, "running", "INPUT_AUTHORIZED")
                    status = 202
                else:
                    if (job["result_sha256"] != data["result_sha256"]
                            or digest(job["result"]) != job["result_sha256"]):
                        raise JobError("RESULT_CHANGED", 409)
                    accepted = data["decision"] == "accept_draft"
                    if accepted:
                        self._check(db, job)
                        if not self._dispatch_matches(db, job):
                            raise JobError("DISPATCH_CONFLICT", 409)
                        try:
                            check_result(job, job["result"])
                        except ProtocolViolation as exc:
                            raise JobError("RESULT_CHANGED", 409) from exc
                    self.store.transition(db, job, "accepted_draft" if accepted else "rejected",
                                          "HUMAN_ACCEPTED_DRAFT" if accepted else "HUMAN_REJECTED")
                    status = 200
            receipt = self._view(db, job)
            db.execute("INSERT INTO requests VALUES(?,?,?,?,?)", (
                owner, data["request_id"], signature, status, json.dumps(receipt, ensure_ascii=False)))
            return status, receipt

    def claim(self, target):
        """Only a queued and still-approved job may create a new dispatch record."""
        with self.store.transaction() as db:
            row = db.execute("SELECT doc FROM jobs WHERE target=? AND state IN ('queued','reconcile_queued') "
                             "ORDER BY state='reconcile_queued' DESC, rowid LIMIT 1", (target,)).fetchone()
            if not row or db.execute("SELECT 1 FROM jobs WHERE target=? AND state IN ("
                                     "'dispatching','running','waiting_input','waiting_auth','cancelling','reconciling')",
                                     (target,)).fetchone():
                return None
            job = json.loads(row["doc"])
            if job["state"] == "reconcile_queued":
                # A read ticket never consumes an approval or reserves a delivery.
                if target != A2A or not self._dispatch_matches(db, job):
                    self.store.transition(db, job, "quarantined", "DISPATCH_CONFLICT")
                    return None
                job["epoch"] += 1
                db.execute("UPDATE dispatch SET epoch=? WHERE attempt=?", (job["epoch"], job["attempt_id"]))
                self.store.transition(db, job, "reconciling", "LOOKUP_STARTED")
                return {**job, "_reconcile_revision": job["revision"]}
            try:
                self._check(db, job)
            except JobError as exc:
                self.store.transition(db, job, "failed", exc.code)
                return None
            attempt = uid()
            # Source verification can cross the deadline. Use one post-check
            # instant to classify expiry and to consume the matching approval.
            now = self.clock()
            if now >= job["expires_at"]:
                self.store.transition(db, job, "failed", "EXPIRED")
                return None
            consumed = db.execute("UPDATE approvals SET consumed_by=? WHERE id=? AND owner=? "
                                  "AND digest=? AND revision=? AND expires_at=? AND expires_at>? "
                                  "AND consumed_by IS NULL",
                                  (attempt, job["job_id"], job["owner"], job["manifest_sha256"],
                                   job["revision"] - 1, job["expires_at"], now))
            if consumed.rowcount != 1:
                self.store.transition(db, job, "failed", "APPROVAL_MISSING")
                return None
            job.update(attempt_id=attempt, message_id=uid(), epoch=job["epoch"] + 1)
            db.execute("INSERT INTO dispatch VALUES(?,?,?,?,?,NULL,NULL)",
                       (job["job_id"], attempt, job["message_id"], target, job["epoch"]))
            self.store.transition(db, job, "dispatching", "ATTEMPT_RESERVED")
            return job

    @staticmethod
    def _dispatch_matches(db, job):
        remote = job["remote"] or {}
        if not isinstance(remote, dict):
            return False
        return db.execute(
            "SELECT 1 FROM dispatch d JOIN approvals a ON a.id=d.id AND a.consumed_by=d.attempt "
            "WHERE d.id=? AND d.attempt=? AND d.message=? AND d.target=? AND d.epoch=? "
            "AND d.remote_id IS ? AND d.context IS ? AND a.owner=? AND a.digest=? "
            "AND a.expires_at=? AND a.revision=?",
            (job["job_id"], job["attempt_id"], job["message_id"], job["target_profile_id"],
             job["epoch"], remote.get("id"), remote.get("context"), job["owner"],
             job["manifest_sha256"], job["expires_at"], job["manifest"]["approval_revision"]),
        ).fetchone() is not None

    def _active(self, db, attempt, *, allow_recovery=False):
        job = self.store.load(db, attempt["job_id"], attempt["owner"])
        recovering = (allow_recovery and job["state"] in ("unknown", "reconciling")
                      and attempt.get("_reconcile_revision") == job["revision"])
        if (job["epoch"] != attempt["epoch"] or job["attempt_id"] != attempt["attempt_id"]
                or ("_reconcile_revision" in attempt and not recovering)
                or (not recovering and job["state"] not in IN_FLIGHT)):
            raise JobError("STALE_ATTEMPT", 409)
        return job

    def snapshot(self, attempt):
        with self.store.transaction() as db:
            return self._active(db, attempt, allow_recovery=True)

    def check_continuation(self, attempt, target, remote):
        """Renew neither authorization nor identity across a delayed retry."""
        with self.store.transaction() as db:
            job = self._active(db, attempt, allow_recovery=True)
            if (job["target_profile_id"] != target or not remote or remote != job["remote"]
                    or not self._dispatch_matches(db, job)):
                raise ProtocolViolation()
            self._check(db, job)
            if target == ACP and (job["cancelled_by_user"] or job["state"] != "running"):
                raise JobError("STALE_PERMISSION", 409)
            return job["answer"]

    def reconciliation_target(self, ticket):
        """Recheck queued read tickets before even contacting the original peer."""
        with self.store.transaction() as db:
            job = self._active(db, ticket, allow_recovery=True)
            if (job["state"] not in ("unknown", "reconciling") or job["target_profile_id"] != A2A
                    or not job["remote"] or not self._dispatch_matches(db, job)):
                raise ProtocolViolation()
            self._check(db, job)
            return job["remote"]

    def reattach(self, ticket, remote, *, needs_input):
        """Resume observation of an existing task after the original peer confirmed its identity."""
        with self.store.transaction() as db:
            job = self._active(db, ticket, allow_recovery=True)
            if (job["state"] not in ("unknown", "reconciling") or job["target_profile_id"] != A2A
                    or not remote or job["remote"] != remote or not self._dispatch_matches(db, job)):
                raise ProtocolViolation()
            if job["cancelled_by_user"] or (needs_input and job.get("supplement_id")):
                return None
            self._check(db, job)
            # No earlier reply authorizes a second send. Only an input request
            # bound to a newly created pending_id can continue this task.
            job.update(answer=None, pending=None)
            self.store.transition(db, job, "running", "PEER_REATTACHED")
            return job

    def authorized(self, attempt):
        with self.store.transaction() as db:
            job = self._active(db, attempt)
            if job["state"] != "dispatching" or job["cancelled_by_user"]:
                return False
            self._check(db, job)
            if (not self._dispatch_matches(db, job)
                    or digest(attempt["manifest"]) != job["manifest_sha256"]
                    or attempt["message_id"] != job["message_id"]
                    or attempt["target_profile_id"] != job["target_profile_id"]):
                raise ProtocolViolation()
            return True

    def bind(self, attempt, remote):
        with self.store.transaction() as db:
            job = self._active(db, attempt)
            if (job["state"] not in ("dispatching", "cancelling")
                    or job["remote"] or not self._dispatch_matches(db, job)):
                raise ProtocolViolation()
            job["remote"] = remote
            db.execute("UPDATE dispatch SET remote_id=?,context=? WHERE attempt=? AND epoch=?",
                       (remote["id"], remote.get("context"), job["attempt_id"], job["epoch"]))
            self.store.transition(db, job, "cancelling" if job["cancelled_by_user"] else "running",
                                  "PEER_BOUND")

    def waiting(self, attempt, kind, options):
        with self.store.transaction() as db:
            job = self._active(db, attempt)
            if job["cancelled_by_user"]:
                return
            if job["state"] != "running" or not job["remote"]:
                raise ProtocolViolation()
            pending = {"attempt_id": job["attempt_id"], "pending_id": uid(), "kind": kind,
                       "options": options}
            pending["pending_digest"] = digest([job["job_id"], job["revision"], pending, job["expires_at"]])
            job.update(pending=pending, answer=None)
            self.store.transition(db, job, "waiting_auth" if kind == "auth" else "waiting_input",
                                  "PEER_NEEDS_INPUT")

    def reserve_supplement(self, attempt):
        with self.store.transaction() as db:
            job = self._active(db, attempt)
            if job["cancelled_by_user"]:
                return None
            self._check(db, job)
            expected = {"choice": "provide", "input_id": job["manifest"]["preview"]["evidence"][0]["id"]}
            if (job.get("supplement_id") or job["answer"] != expected or job["target_profile_id"] != A2A
                    or job["state"] != "running" or not job["remote"] or not self._dispatch_matches(db, job)):
                raise ProtocolViolation()
            job.update(supplement_id=uid(), answer=None)
            self.store.transition(db, job, "running", "SUPPLEMENT_RESERVED")
            return job["supplement_id"]

    def finish(self, attempt, state, reason, result=None):
        if state not in {"pending_review", "unknown", "failed", "quarantined", "rejected", "cancelled"}:
            raise ProtocolViolation()
        with self.store.transaction() as db:
            job = self._active(db, attempt, allow_recovery=True)
            if not self._dispatch_matches(db, job):
                state, reason = "quarantined", "DISPATCH_CONFLICT"
            elif state == "pending_review":
                if job["cancelled_by_user"]:
                    state, reason = "quarantined", "LATE_AFTER_CANCEL"
                else:
                    try:
                        self._check(db, job)
                        check_result(job, result)
                    except (JobError, ProtocolViolation, ValueError):
                        state, reason = "quarantined", "UNVERIFIED_RESULT"
                    else:
                        job.update(result=result, result_sha256=digest(result))
            # A supplement with a lost reply can still finish later. Reopen
            # GET only; the durable supplement_id continues to forbid a resend.
            read_only = (reason == "DELIVERY_UNCONFIRMED"
                         or (reason == "RECOVERY_UNCONFIRMED" and job.get("supplement_id")))
            job["lookup_available"] = bool(state == "unknown" and read_only
                                           and job["target_profile_id"] == A2A and job["remote"]
                                           and not job["cancelled_by_user"])
            job.update(answer=None, pending=None)
            self.store.transition(db, job, state, reason)

    def recover(self):
        """Fence abandoned attempts. Returning a ticket authorizes reads only."""
        with self.store.transaction() as db:
            tickets = []
            for row in db.execute("SELECT doc FROM jobs WHERE state IN "
                                  "('dispatching','running','waiting_input','waiting_auth',"
                                  "'cancelling','unknown','reconcile_queued','reconciling')").fetchall():
                job = json.loads(row["doc"])
                if not self._dispatch_matches(db, job):
                    job.update(pending=None, answer=None)
                    self.store.transition(db, job, "quarantined", "DISPATCH_CONFLICT")
                    continue
                reason = "RECOVERY_READ_ONLY"
                can_read = bool(job["remote"]) and job["target_profile_id"] == A2A
                if can_read:
                    try:
                        self._check(db, job)
                    except JobError as exc:
                        can_read, reason = False, exc.code
                if (not can_read and job["state"] == "unknown" and not job.get("lookup_available")
                        and not job["pending"] and not job["answer"]
                        and db.execute("SELECT 1 FROM events WHERE id=? AND seq=? AND reason_code=?",
                                       (job["job_id"], job["revision"], reason)).fetchone()):
                    # No readable peer or live worker remains. A subsequent
                    # restart must not manufacture another state change.
                    continue
                job.update(epoch=job["epoch"] + 1, pending=None, answer=None, lookup_available=False)
                db.execute("UPDATE dispatch SET epoch=? WHERE attempt=?", (job["epoch"], job["attempt_id"]))
                self.store.transition(db, job, "unknown", reason)
                if can_read:
                    # This marker never enters the journal or a web response.
                    tickets.append({**job, "_reconcile_revision": job["revision"]})
            return tickets
