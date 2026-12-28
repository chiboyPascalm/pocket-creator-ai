# Pocket Creator AI

**Plan, write, organize and export your content.**

Pocket Creator AI is an all-in-one content creation workspace for creators, entrepreneurs and small businesses. It combines a practical browser-based writing studio with reusable templates, searchable drafts, project folders, a monthly content planner and a local image library. Create and edit documents, preview them, print or save them as PDF, export self-contained HTML, and back up or restore your workspace.

**The core workspace works without AI.** You can write, save, organize, plan and export content without invoking a model or connecting to Anna. Optional Anna-powered AI assistance can generate and refine social posts, captions, video scripts, stories, promotions and ebooks when the host connection is available.

## Executable downloads

**Latest executable release: [v0.1.12-reverified](https://github.com/chiboyPascalm/pocket-creator-ai/releases/tag/v0.1.12-reverified)**

Download the package for your operating system:

- [macOS ARM64](https://github.com/chiboyPascalm/pocket-creator-ai/releases/download/v0.1.12-reverified/tool-chiboygodwinpascal-creator-ai-b6kws47a-0.1.12-darwin-arm64.tar.gz)
- [macOS x86_64](https://github.com/chiboyPascalm/pocket-creator-ai/releases/download/v0.1.12-reverified/tool-chiboygodwinpascal-creator-ai-b6kws47a-0.1.12-darwin-x86_64.tar.gz)
- [Linux x86_64](https://github.com/chiboyPascalm/pocket-creator-ai/releases/download/v0.1.12-reverified/tool-chiboygodwinpascal-creator-ai-b6kws47a-0.1.12-linux-x86_64.tar.gz)
- [Windows x86_64](https://github.com/chiboyPascalm/pocket-creator-ai/releases/download/v0.1.12-reverified/tool-chiboygodwinpascal-creator-ai-b6kws47a-0.1.12-windows-x86_64.zip)

The release page contains SHA-256 digests and verification details for all four packages. The app version is **0.9.0**; the executable version is **0.1.12**.

## What you can do without AI

- Write and edit Markdown documents with bold, italic, headings, lists, quotes and divider shortcuts
- Start from built-in templates or create your own reusable templates
- Track word count, character count and estimated reading time
- Autosave, search, reopen, duplicate and delete up to 100 drafts
- Organize documents into folders/projects
- Plan content with dated tasks, editable statuses and a monthly calendar
- Store up to 40 locally processed JPG/PNG/WebP images in the browser's IndexedDB library
- Insert images into documents and preview or print them
- Preview supported Markdown formatting and print using the device print dialog, including Save as PDF where supported
- Export plain text or self-contained HTML with referenced images embedded
- Export and restore a validated JSON workspace backup, including drafts, planner items, custom templates and images
- View a dashboard of drafts, folders, planner activity and publishing progress
- Inspect browser storage usage and request persistent storage where supported

## Optional Anna AI assistance

- Generate video scripts, stories, social posts, product promotions, captions and structured ebooks
- Choose writing tones, video platforms and durations, target audiences and ebook sizes
- Save reusable brand profiles and linked product/service details
- Personalize generation with selected brand and product facts
- Refine generated drafts with focused actions
- Preserve original generated content separately from edited/refined content
- Save and manage AI drafts and export branded PDFs

## Data, privacy and storage

Standalone drafts, planner items and custom templates are stored in the current browser on the current device. Images are stored separately in IndexedDB and included in version 2 JSON workspace backups. Standalone workspace data is not automatically synchronized across devices or browser profiles. Export a JSON backup before clearing browser data, changing browsers or moving to another device. Browser storage estimates may be approximate, and persistent-storage requests may be unavailable or denied. Keep an external backup of important work.

## Quick reviewer walkthrough

To evaluate the standalone utility without AI:
1. Open the writing workspace and create a document from a built-in template.
2. Save it, refresh the page and reopen it from Saved Workspace Drafts.
3. Duplicate the document, then delete only the duplicate.
4. Add a dated item to the content planner and change its status.
5. Add an image to the local image library and insert it into a document.
6. Preview the document, then export it as HTML with the image embedded.
7. Export a JSON workspace backup.

These workflows demonstrate the app's independent writing, organization, planning, media and export functions. AI generation is an optional additional capability, not a requirement for using the workspace.

## Validation

Run the Executa unit tests:

    python executas/creator-ai/test_promo_factual_guard.py

Run app contract and package-layout tests:

    python tests/test_app_contract.py
    python tests/test_package_layout.py

The package-layout test is an additional structural smoke test for the static app entry, local bundled assets, and bundled Executa path/version/tool identity. It does not replace Anna's validator.

Install the Anna App CLI for local validation:

    npm install --global @anna-ai/cli@0.1.74
    anna-app validate
    anna-app validate --strict

GitHub Actions runs Anna validation, JSON manifest checks, JavaScript syntax checks, app contract tests, package-layout checks and Executa regression tests. Passing CI does not replace hands-on browser/device testing or a real Anna-hosted invocation test.

## Local development

    anna-app dev

The standalone workspace works without an active Anna host connection. AI generation requires an active Anna host connection and the bundled Creator AI Executa. AI brand profiles and AI draft history may sync through Anna host storage; standalone workspace drafts and planner items remain local to the browser.

Review factual claims and personalize every AI-assisted draft before publishing.

## Copyright and licence

Copyright © 2026 Chiboy Godwin Pascal. All rights reserved for the original Pocket Creator AI materials authored by the project owner.

This repository is publicly viewable, but it is not released under an open-source licence. Public access does not grant general permission to commercially reuse, redistribute, or create derivative works from the owner's original materials.

See LICENSE for the proprietary licence terms. Third-party components remain subject to their respective licences.
