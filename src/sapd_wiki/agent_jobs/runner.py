"""One dispatch worker per fixed target. Recovery never re-enters start()."""

from __future__ import annotations

import threading

from .models import A2A, JobError, ProtocolViolation, UnknownDelivery


class Runner:
    def __init__(self, service, adapters):
        self.service, self.adapters = service, adapters
        self.stopping = threading.Event()
        self.threads = []
        self.errors = []

    def start(self):
        recovered = self.service.recover()
        for target, adapter in self.adapters.items():
            tickets = [t for t in recovered if t["target_profile_id"] == target and target == A2A]
            thread = threading.Thread(target=self._work, args=(target, adapter, tickets), daemon=True)
            self.threads.append(thread)
            thread.start()

    def _work(self, target, adapter, tickets):
        for ticket in tickets:
            self._run(adapter.reconcile, ticket)
        while not self.stopping.wait(.05):
            job = self.service.claim(target)
            if job:
                execute = adapter.reconcile if "_reconcile_revision" in job else adapter.start
                self._run(execute, job)

    def _run(self, execute, job):
        try:
            outcome = execute(job, self.service, self.stopping)
        except (UnknownDelivery, OSError, TimeoutError):
            outcome = ("unknown", "DELIVERY_UNCONFIRMED", None)
        except (ProtocolViolation, KeyError, ValueError, TypeError, AttributeError, IndexError):
            outcome = ("quarantined", "PROTOCOL_CONFLICT", None)
        except JobError as exc:
            if exc.code == "STALE_ATTEMPT":
                return
            outcome = ("quarantined", exc.code, None)
        except Exception as exc:
            self.errors.append(type(exc).__name__)
            outcome = ("unknown", "WORKER_INTERRUPTED", None)
        try:
            self.service.finish(job, *outcome)
        except ProtocolViolation:
            self.service.finish(job, "quarantined", "PROTOCOL_CONFLICT")
        except JobError as exc:
            if exc.code != "STALE_ATTEMPT":
                raise

    def close(self):
        self.stopping.set()
        for thread in self.threads:
            thread.join(timeout=15)
            if thread.is_alive():
                raise RuntimeError("Synthetic dispatch worker did not exit")
