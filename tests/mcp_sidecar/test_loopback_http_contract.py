from __future__ import annotations

from pathlib import Path
import sys
import unittest

SRC_ROOT = Path(__file__).resolve().parents[2] / "src"
REPO_ROOT = SRC_ROOT.parent
sys.path.insert(0, str(SRC_ROOT))

from sapd_wiki.local_mcp.control_models import ResponsePolicyViolation, assert_safe_response
from sapd_wiki.local_mcp.lifecycle import fixed_profile_port


class LoopbackHttpContractTests(unittest.TestCase):
    def test_every_release_profile_uses_the_single_fixed_port(self) -> None:
        for profile in ("stable", "beta", "dev"):
            with self.subTest(profile=profile):
                self.assertEqual(fixed_profile_port(profile), 28775)

    def test_active_transport_and_sidecar_are_plain_http_without_auth_stack(self) -> None:
        transport = (REPO_ROOT / "src/sapd_wiki/local_mcp/transport.py").read_text()
        sidecar = (REPO_ROOT / "src/sapd_wiki/local_mcp/sidecar.py").read_text()

        self.assertIn("FastMCP", transport)
        self.assertIn('"stateless_http": True', transport)
        self.assertIn('"streamable_http_path": "/mcp"', transport)
        self.assertIn("provider: LocalOAuthProvider | None = None", transport)
        self.assertIn("MCP_PORT = 28775", sidecar)
        self.assertIn("build_transport_app(", sidecar)
        self.assertNotIn("provider=", sidecar)
        self.assertNotIn("ssl_context", sidecar)
        self.assertNotIn("certificate_path", sidecar)

    def test_safe_control_projection_rejects_credential_fields(self) -> None:
        with self.assertRaises(ResponsePolicyViolation):
            assert_safe_response({"settings": {"private_key": "must-not-leak"}})


if __name__ == "__main__":
    unittest.main()
