from __future__ import annotations

import asyncio
import unittest

import anyio
import httpx
from starlette.types import Receive, Scope, Send

from sapd_wiki.local_mcp.transport import TransportContractMiddleware


HOST = "127.0.0.1:28775"
ORIGIN = "http://127.0.0.1:28775"


async def _send_ok(send: Send) -> None:
    await send(
        {
            "type": "http.response.start",
            "status": 200,
            "headers": [(b"content-type", b"application/json")],
        }
    )
    await send(
        {
            "type": "http.response.body",
            "body": b'{"ok":true}',
            "more_body": False,
        }
    )


class TransportConcurrencyTests(unittest.TestCase):
    async def _post_many(
        self, app: TransportContractMiddleware, count: int
    ) -> list[httpx.Response]:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport,
            base_url=f"http://{HOST}",
            headers={"Accept": "application/json"},
        ) as client:
            return await asyncio.gather(
                *(
                    client.post(
                        "/mcp",
                        json={
                            "jsonrpc": "2.0",
                            "id": request_id,
                            "method": "tools/list",
                            "params": {},
                        },
                    )
                    for request_id in range(count)
                )
            )

    def test_eight_simultaneous_light_requests_are_queued_and_succeed(self) -> None:
        async def exercise() -> None:
            active = 0
            peak = 0
            lock = anyio.Lock()

            async def light_app(_scope: Scope, _receive: Receive, send: Send) -> None:
                nonlocal active, peak
                async with lock:
                    active += 1
                    peak = max(peak, active)
                await anyio.sleep(0.01)
                async with lock:
                    active -= 1
                await _send_ok(send)

            app = TransportContractMiddleware(
                light_app,
                canonical_host=HOST,
                canonical_origin=ORIGIN,
                concurrent_requests=4,
                timeout_seconds=1,
            )
            responses = await self._post_many(app, 8)
            self.assertEqual(
                [response.status_code for response in responses], [200] * 8
            )
            self.assertLessEqual(peak, 4)

        asyncio.run(exercise())

    def test_wait_timeout_and_handler_timeout_both_release_semaphore(self) -> None:
        async def exercise() -> None:
            async def immediate_app(_scope: Scope, _receive: Receive, send: Send) -> None:
                await _send_ok(send)

            waiting_app = TransportContractMiddleware(
                immediate_app,
                canonical_host=HOST,
                canonical_origin=ORIGIN,
                concurrent_requests=1,
                timeout_seconds=0.03,
            )
            waiting_transport = httpx.ASGITransport(app=waiting_app)
            async with httpx.AsyncClient(
                transport=waiting_transport,
                base_url=f"http://{HOST}",
                headers={"Accept": "application/json"},
            ) as client:
                await waiting_app._semaphore.acquire()
                try:
                    timed_wait = await client.post(
                        "/mcp",
                        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
                    )
                finally:
                    waiting_app._semaphore.release()
                self.assertEqual(timed_wait.status_code, 504)
                self.assertEqual(timed_wait.json()["error"], "REQUEST_TIMEOUT")
                released_wait = await client.post(
                    "/mcp",
                    json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
                )
                self.assertEqual(released_wait.status_code, 200)

            calls = 0

            async def timeout_app(_scope: Scope, _receive: Receive, send: Send) -> None:
                nonlocal calls
                calls += 1
                if calls == 1:
                    await anyio.sleep(0.1)
                    return
                await _send_ok(send)

            handler_timeout_app = TransportContractMiddleware(
                timeout_app,
                canonical_host=HOST,
                canonical_origin=ORIGIN,
                concurrent_requests=1,
                timeout_seconds=0.03,
            )
            timeout_transport = httpx.ASGITransport(app=handler_timeout_app)
            async with httpx.AsyncClient(
                transport=timeout_transport,
                base_url=f"http://{HOST}",
                headers={"Accept": "application/json"},
            ) as client:
                timed_handler = await client.post(
                    "/mcp",
                    json={"jsonrpc": "2.0", "id": 3, "method": "tools/list"},
                )
                released_handler = await client.post(
                    "/mcp",
                    json={"jsonrpc": "2.0", "id": 4, "method": "tools/list"},
                )
            self.assertEqual(timed_handler.status_code, 504)
            self.assertEqual(timed_handler.json()["error"], "REQUEST_TIMEOUT")
            self.assertEqual(released_handler.status_code, 200)
            self.assertEqual(calls, 2)

        asyncio.run(exercise())


if __name__ == "__main__":
    unittest.main()
