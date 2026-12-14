"""Validate the Anna app package layout without requiring the Anna CLI."""
import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


class AssetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script" and attrs.get("src"):
            self.assets.append(attrs["src"])
        if tag == "link" and attrs.get("href") and attrs.get("rel") in ("stylesheet", "modulepreload", "preload"):
            self.assets.append(attrs["href"])


class PackageLayoutTests(unittest.TestCase):
    def test_app_and_ui_manifests_resolve_to_existing_bundle(self):
        app = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
        manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(app["slug"], "pocket-creator-ai")
        self.assertEqual(manifest["ui"]["bundle"]["format"], "static-spa")
        entry = manifest["ui"]["bundle"]["entry"]
        self.assertEqual(entry, "index.html")
        self.assertTrue((ROOT / "bundle" / entry).is_file())
        self.assertEqual(app["version"], "0.9.0")

    def test_every_local_script_and_stylesheet_reference_exists(self):
        parser = AssetParser()
        parser.feed((ROOT / "bundle/index.html").read_text(encoding="utf-8"))
        self.assertTrue(parser.assets, "Expected bundled scripts or stylesheets")
        for asset in parser.assets:
            parsed = urlparse(asset)
            self.assertFalse(parsed.scheme or parsed.netloc, f"External asset is not bundled: {asset}")
            self.assertFalse(asset.startswith(("/", "//")), f"Asset must be relative to the bundle: {asset}")
            path = (ROOT / "bundle" / parsed.path).resolve()
            self.assertTrue(path.is_relative_to((ROOT / "bundle").resolve()), f"Asset escapes bundle: {asset}")
            self.assertTrue(path.is_file(), f"Missing bundled asset: {asset}")

    def test_bundled_executa_path_version_and_tool_identity_match(self):
        app = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
        executa_path = ROOT / app["bundled_executas"]["creator-ai"]["path"]
        executa = json.loads((executa_path / "executa.json").read_text(encoding="utf-8"))
        self.assertEqual(executa["slug"], "creator-ai")
        self.assertEqual(executa["version"], "0.1.12")
        self.assertEqual(manifest_tool_id(), executa["tool_id"])
        self.assertTrue((executa_path / "creator_ai_plugin.py").is_file())
        self.assertTrue((executa_path / "package_binary.py").is_file())

def manifest_tool_id():
    ids = (ROOT / "bundle/anna-tool-ids.js").read_text(encoding="utf-8")
    match = re.search(r'"creator-ai"\\s*:\\s*"([^"]+)"', ids)
    if not match:
        raise AssertionError("Creator AI tool ID mapping is missing")
    return match.group(1)


if __name__ == "__main__":
    unittest.main()
