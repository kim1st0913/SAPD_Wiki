"""Verify the shared workspace projection via the two real local HTTP handlers."""
import json
import os
import unittest
from unittest.mock import patch

from sapd_wiki import api_server
from tests.mcp_integration.test_isolated_agent_lab import ROOT, bundle, listener, request


class DefaultMaturityProfileTests(unittest.TestCase):
    def test_readonly_seeds_in_default_web_and_bundle_profiles(self):
        packages = ROOT / "frontend/capability-browser/public/data"
        if not (packages / "capability-workbench.json").is_file():
            self.skipTest("requires a packaged capability-workbench fixture")
        for packaged, runtime, profile in [(False, "web", "development"), (True, "bundle", "delivery")]:
            api = bundle.projection_api if packaged else api_server
            with (
                self.subTest(profile=profile),
                patch.dict(os.environ, SAPD_MATURITY_WORKSPACE_DIR="", SAPD_MATURITY_CANDIDATE_DIR=""),
                patch.object(api.maturity_workspace, "_store_selection", None),
                patch.object(api, "RUNTIME_LABEL", runtime),
                patch.object(api, "DATA_PACKAGE_ROOT", packages),
                patch.object(api, "_DATA_PACKAGE_CACHE", {}),
                listener(packaged) as (server, token),
            ):
                status, raw, _ = request(server, "/api/v1/maturity/workspace", token)
                self.assertEqual(status, 200)
                workspace = json.loads(raw)["data"]
                self.assertEqual(workspace["projectProfile"], profile)
                self.assertEqual(workspace["persistence"], "browser_local_only")
                self.assertEqual(sorted(workspace["projectDetails"]), ["demo-project-001", "demo-project-002"])
                status, raw, _ = request(server, "/api/v1/maturity/summary", token)
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(raw)["data"]["dataState"], "summary_unavailable")
