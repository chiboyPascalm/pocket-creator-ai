# Anna Cloud Agent fresh-install smoke test

This checklist requires the app to be installed in an Anna test environment with the bundled Executa tool available. It was not executable in the offline source-review environment; record the result for each step when run in Anna.

## Fresh install and persistence journey

1. Install the review build as a fresh app instance. Confirm the Anna host connects and the Creator AI tool is available.
2. Create a brand profile with a unique test name, a verified business description, a brand voice and a target audience. Save it and confirm it appears in the brand selector.
3. Create a product/service linked to that brand. Enter only verified product details and save it.
4. Reload or close and reopen the app. Confirm the brand, voice, audience, product and product-to-brand link remain available.
5. Select the brand and product. Enter a separate manual business detail and a test topic. Generate a draft.
6. Confirm the generated content reflects the supplied brand voice and selected profile details without inventing product features, prices, guarantees or outcomes. Check the Anna Executa invocation uses the unchanged tool ID and the `generate` method.
7. Edit a sentence in the generated draft. Wait for autosave, reload the app, reopen the draft and confirm the edit remains.
8. Open **View original generated content** and confirm the original generated text is still present and unchanged.
9. Copy the draft and confirm the clipboard contains the edited version. Download the PDF and confirm it contains the edited version and retains the existing Pocket Creator AI logo and creator footer.
10. Run each refinement action on a non-promotional draft: Shorten, More energetic, Rewrite opening hook, More conversational, and Improve clarity and flow. Confirm the result is saved and the original text remains unchanged.
11. Create a promotional draft and run each refinement action. Confirm promotional refinement uses the safe local refinement path and does not invoke free-form AI rewriting or add new product claims. Confirm existing supplied facts and hashtags remain present.
12. Reload and reopen the refined draft. Confirm the latest edited/refined content and original generated content are both retained.
13. Delete the test product and brand. Confirm the deletion persists after reload. If deleting a brand with linked products, confirm the products are retained but unlinked.

## Evidence to record

- Anna app version and bundled Executa version.
- Anna host connection status.
- Tool ID and method names observed in the Cloud Agent logs.
- Whether profile/product persistence survived reload.
- Whether edit, original content, copy and PDF checks passed.
- Whether all five refinements passed for both a non-promotional and promotional draft.
- Any Cloud Agent or storage errors, with timestamps and sanitized logs.

Do not use real customer data for this test. Use a disposable test profile and fictional test business details.
