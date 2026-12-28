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

    def test_profile_deletion_uses_in_app_confirmation_and_real_handlers(self):
        for element_id in (
            "profile-delete-dialog", "profile-delete-title",
            "profile-delete-message", "profile-delete-cancel",
            "profile-delete-confirm",
        ):
            self.assertIn(f'id="{element_id}"', HTML)
        self.assertIn('data-profile-action="delete-brand"', HTML)
        self.assertIn('data-profile-action="delete-product"', HTML)
        self.assertIn('data-profile-action="confirm"', HTML)
        self.assertIn('role="group"', HTML)
        self.assertIn('document.addEventListener("click", event =>', JS)
        self.assertIn('event.stopImmediatePropagation()', JS)
        self.assertIn('action === "delete-brand"', JS)
        self.assertIn('action === "delete-product"', JS)
        self.assertIn("async function deleteBrand(id)", JS)
        self.assertIn("async function deleteProduct(id)", JS)
        self.assertIn('storageHost.storage.set({scope: "app", key, value})', JS)
        self.assertIn("if (options.requireHostSync)", JS)
        self.assertIn("await sync;", JS)
        self.assertIn("Brand collection rollback failed:", JS)
        self.assertIn("Product collection rollback after brand deletion failed:", JS)
        self.assertIn("Product deletion rollback failed:", JS)
        self.assertGreaterEqual(JS.count("let rollbackComplete = true;"), 2)
        self.assertIn("assign(value.filter(item => item?.id))", JS)
        self.assertNotIn("const merged = new Map", JS)
        self.assertNotIn('confirm("Delete this brand profile?', JS)
        self.assertNotIn('confirm("Delete this saved product or service?', JS)

    def test_all_five_refinement_actions_are_wired(self):
        actions = set(re.findall(r'data-refine="([^"]+)"', HTML))
        self.assertEqual(actions, {"shorten", "energetic", "hook", "conversational", "clarity"})
        self.assertIn('refineDraft(button.dataset.refine)', JS)

    def test_original_and_edited_content_are_separate(self):
        self.assertIn("originalContent", JS)
        self.assertIn("originalContent: settings.originalContent || content", JS)
        self.assertIn('id="original-output"', HTML)
        self.assertIn('draft.content = editableContent()', JS)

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

    def test_cloud_agent_smoke_test_is_documented(self):
        checklist = (ROOT / "tests/ANNA_CLOUD_AGENT_SMOKE_TEST.md").read_text(encoding="utf-8")
        self.assertIn("fresh-install", checklist)
        self.assertIn("reload", checklist)
        self.assertIn("Cloud Agent", checklist)

    def test_app_version_and_required_executa_version_incremented(self):
        self.assertEqual(APP_META["version"], "0.9.0")
        self.assertEqual(APP_MANIFEST["required_executas"][0]["min_version"], "0.1.12")

    def test_create_another_version_reuses_active_draft_settings(self):
        self.assertIn('el("again").addEventListener("click",()=>generate({reuseActiveDraft:true}))', JS)
        self.assertIn('drafts.find(draft => draft.id === activeDraftId)', JS)
        self.assertIn('if (sourceDraft) applyDraftSettings(sourceDraft)', JS)
        self.assertIn('sourceDraft?.topic || el("topic").value', JS)
        self.assertIn('sourceDraft?.business ??', JS)
        self.assertIn('brandVoice: profile.brandVoice', JS)
        self.assertIn('await saveDraftEntry(content, topic, business, kind, tone, settings)', JS)

    def test_failed_variation_restores_original_active_draft(self):
        self.assertIn('current = sourceDraft.content', JS)
        self.assertIn('originalContent = sourceDraft.originalContent || sourceDraft.content', JS)
        self.assertIn('activeDraftId = sourceDraft.id || ""', JS)

    def test_draft_save_requires_a_durable_history_store(self):
        self.assertIn("let localHistorySaved = false", JS)
        self.assertIn("let hostHistorySaved = false", JS)
        self.assertIn("if (!localHistorySaved && !hostHistorySaved)", JS)
        self.assertIn("Draft was not saved:", JS)

    def test_draft_state_is_committed_only_after_history_persistence(self):
        start = JS.index("async function saveDraftEntry(")
        end = JS.index("\n\nasync function restoreDraftHistory()", start)
        save_function = JS[start:end]
        failure_check = save_function.index(
            "if (!localHistorySaved && !hostHistorySaved)"
        )
        state_commit = save_function.index("drafts = nextDrafts;")
        active_commit = save_function.index("activeDraftId = entry.id;")
        self.assertLess(failure_check, state_commit)
        self.assertLess(failure_check, active_commit)


    def test_standalone_workspace_is_available_without_ai(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in (
            "standalone-workspace", "studio-title", "studio-editor",
            "studio-word-count", "studio-char-count", "studio-save",
            "studio-export", "studio-drafts", "content-planner",
            "planner-title", "planner-date", "planner-add", "planner-items",
        ):
            self.assertIn('id="' + element_id + '"', HTML)
        self.assertIn('src="./standalone.js"', HTML)
        self.assertIn("localStorage.setItem(DRAFTS_KEY", standalone)
        self.assertIn("new Blob(", standalone)
        self.assertIn("function addPlannerItem()", standalone)
        self.assertIn("function updateMetrics()", standalone)
        self.assertNotIn("AnnaAppRuntime", standalone)


    def test_local_image_library_and_image_aware_workspace_backup(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-image-add", "studio-image-files", "studio-image-status", "studio-image-gallery"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("function openImageDatabase(", "function imageLibraryList(",
                       "function imageLibraryPut(", "function imageLibraryReplace(",
                       "function addImages(", "function insertImageIntoDocument(",
                       "function renderImageLibrary(", "function hydratePreviewImages(",
                       "function imageBlobToDataUrl(", "function imageDataUrlToBlob(",
                       "schemaVersion: 2", "MAX_LIBRARY_IMAGES = 40",
                       "MAX_IMAGE_BYTES = 1500000", "data-pocket-image"):
            self.assertIn(marker, standalone)
        self.assertIn("indexedDB.open(", standalone)
        self.assertIn("await imageLibraryReplace(safeImages)", standalone)
        self.assertIn("30 * 1024 * 1024", standalone)
        self.assertIn("MAX_LIBRARY_BYTES = 10 * 1024 * 1024", standalone)
        self.assertIn("accept=\"image/jpeg,image/png,image/webp\"", HTML)

    def test_workspace_dashboard_image_management_and_self_contained_html_export(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-dashboard", "dashboard-draft-count", "dashboard-project-count",
                           "dashboard-planner-count", "dashboard-ready-count", "dashboard-recent-drafts",
                           "dashboard-progress", "studio-export-html"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("function renderWorkspaceDashboard(", "function exportDocumentHtml(",
                       'textContent = "Replace"', 'textContent = "Rename"',
                       "Existing document references still work", "Self-contained HTML exported"):
            self.assertIn(marker, standalone)
        self.assertIn("node.src=await imageBlobToDataUrl(record.blob)", standalone)
        self.assertIn("renderWorkspaceDashboard();", standalone)

    def test_standalone_markdown_preview_and_print_pdf(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-preview", "studio-print-pdf", "studio-print-preview",
                           "studio-preview-title", "studio-preview-content", "studio-preview-close"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("function markdownToPreview(", "function markdownInline(",
                       "function escapePreviewHtml(", "function updateDocumentPreview(",
                       "function printDocumentPdf(", "window.print()"):
            self.assertIn(marker, standalone)
        self.assertIn("@media print", HTML)
        self.assertIn("body.printing #studio-print-preview", HTML)
        self.assertIn("Save as PDF", HTML)

    def test_workspace_backup_duplicate_and_planner_edit_are_available(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-backup-export", "studio-backup-import", "studio-backup-file",
                           "planner-edit-id", "planner-cancel-edit"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("function duplicateDraft(", "function exportWorkspaceBackup(",
                       "function importWorkspaceBackup(", "function editPlannerItem(",
                       "function resetPlannerForm(", "schemaVersion: 2"):
            self.assertIn(marker, standalone)
        self.assertIn("30 * 1024 * 1024", standalone)
        self.assertIn("window.confirm(", standalone)

    def test_workspace_storage_protection_and_backup_status(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-storage-health", "studio-last-backup",
                           "studio-storage-check", "studio-storage-protect"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("async function refreshStorageHealth(",
                       "async function requestPersistentWorkspaceStorage(",
                       "storage.estimate()", "storage.persist()",
                       "LAST_BACKUP_KEY", "Browser storage may be cleared",
                       "Last workspace backup:"):
            self.assertIn(marker, standalone)
        self.assertIn("localStorage.setItem(LAST_BACKUP_KEY", standalone)
        self.assertIn("currentSaved ? \"success\" : \"error\"", standalone)

    def test_standalone_workspace_has_search_folders_templates_and_calendar(self):
        standalone = (ROOT / "bundle/standalone.js").read_text(encoding="utf-8")
        for element_id in ("studio-search", "studio-folder", "studio-folder-filter",
                           "custom-template-name", "save-custom-template",
                           "studio-calendar", "calendar-prev", "calendar-next"):
            self.assertIn('id="' + element_id + '"', HTML)
        for marker in ("function insertMarkdown(", "function saveCustomTemplate(",
                       "function renderCustomTemplates(", "function renderCalendar(",
                       "function renderFolderFilter(", "CUSTOM_TEMPLATES_KEY"):
            self.assertIn(marker, standalone)
        self.assertIn('data-format="bold"', HTML)
        self.assertIn('data-format="bullet"', HTML)


if __name__ == "__main__":
    unittest.main()
