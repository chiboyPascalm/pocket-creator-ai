"""Static contract tests for Pocket Creator AI's Anna app bundle."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "bundle/index.html").read_text(encoding="utf-8")
JS = (ROOT / "bundle/app.js").read_text(encoding="utf-8")
TOOL_IDS = (ROOT / "bundle/anna-tool-ids.js").read_text(encoding="utf-8")
APP_META = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
APP_MANIFEST = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))


class AppContractTests(unittest.TestCase):
    def test_all_direct_dom_ids_exist_in_bundle(self):
        html_ids = set(re.findall(r'\bid="([^"]+)"', HTML))
        js_ids = set(re.findall(r'el\("([^"]+)"\)', JS))
        self.assertEqual(js_ids - html_ids, set())

    def test_brand_and_product_profile_controls_exist(self):
        for element_id in (
            "brand-select", "brand-name", "brand-voice", "brand-details",
            "brand-audience", "save-brand", "delete-brand", "product-select",
            "product-name", "product-details", "save-product", "delete-product",
        ):
            self.assertIn(f'id="{element_id}"', HTML)

    def test_all_five_refinement_actions_are_wired(self):
        actions = set(re.findall(r'data-refine="([^"]+)"', HTML))
        self.assertEqual(actions, {"shorten", "energetic", "hook", "conversational", "clarity"})
        self.assertIn('refineDraft(button.dataset.refine)', JS)

    def test_original_and_edited_content_are_separate(self):
        self.assertIn("originalContent", JS)
        self.assertIn("originalContent: settings.originalContent || content", JS)
        self.assertIn('id="original-output"', HTML)
        self.assertIn("const nextContent = editableContent()", JS)
        self.assertIn("draft.content = nextContent", JS)

    def test_latest_draft_metadata_and_profile_selection_restore_after_reload(self):
        self.assertIn("if (restoredDraft) applyDraftSettings(restoredDraft)", JS)
        self.assertIn("renderProfiles(draft.brandId || \"\", draft.productId || \"\")", JS)

    def test_copy_and_pdf_use_current_editor_value(self):
        self.assertIn('downloadPdf(el("topic").value.trim() || el("kind").value || "Pocket Creator Draft",editableContent())', JS)
        self.assertIn("navigator.clipboard.writeText(content)", JS)

    def test_existing_anna_tool_identity_is_preserved(self):
        expected = "tool-chiboygodwinpascal-creator-ai-b6kws47a"
        self.assertIn(expected, TOOL_IDS)
        self.assertIn(expected, JS)

    def test_brand_voice_is_sent_as_style_not_business_fact(self):
        self.assertIn("brandVoice: brand?.voice", JS)
        self.assertIn("brand_voice: profile.brandVoice", JS)
        self.assertNotIn("Preferred brand voice:", JS)

    def test_draft_persistence_serializes_writes(self):
        self.assertIn("let draftSaveQueue = Promise.resolve()", JS)
        self.assertIn("draftSaveQueue.then(save, save)", JS)

    def test_draft_persistence_rolls_back_failed_partial_saves(self):
        self.assertIn("const previousContent = draft.content", JS)
        self.assertIn("draft.content = previousContent", JS)
        self.assertIn("Anna storage rollback could not be fully synchronized", JS)
        self.assertIn("Your previous draft has been restored", JS)

    def test_new_draft_save_reports_partial_storage_failures(self):
        self.assertIn("let localSaved = false", JS)
        self.assertIn("let hostSaved = !host", JS)
        self.assertIn("Draft saved locally, but Anna storage did not sync it", JS)
        self.assertIn("Draft generated, but saving failed", JS)
        self.assertIn("Draft refined, but saving is incomplete", JS)

    def test_cloud_agent_smoke_test_is_documented(self):
        checklist = (ROOT / "tests/ANNA_CLOUD_AGENT_SMOKE_TEST.md").read_text(encoding="utf-8")
        self.assertIn("fresh-install", checklist)
        self.assertIn("reload", checklist)
        self.assertIn("Cloud Agent", checklist)

    def test_app_version_and_required_executa_version_incremented(self):
        self.assertEqual(APP_META["version"], "0.2.6")
        self.assertEqual(APP_MANIFEST["required_executas"][0]["min_version"], "0.1.12")


if __name__ == "__main__":
    unittest.main()
