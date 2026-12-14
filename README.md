# Pocket Creator AI

Pocket Creator AI is a content-production workspace for creators, small businesses, entrepreneurs and social media managers. Its core writing, planning, organization and export workflows work locally without an AI model. Optional AI assistance is provided through Anna and the bundled Creator AI Executa.

## Standalone tools (no AI required)
- Write and edit content in a dedicated Markdown workspace with bold, italic, headings, lists, quotes and divider shortcuts
- Search saved documents and organize drafts into named folders/projects
- Save your own reusable templates alongside built-in templates
- Start from reusable social post, caption, video script, product description, announcement and story-outline templates
- Track word count, character count and estimated reading time
- Autosave the current workspace locally and save, reopen or delete up to 100 drafts
- Duplicate saved documents without changing the originals
- Export and restore a validated JSON backup of drafts, planner items and custom templates
- Clean excess spaces and export drafts as plain-text files
- Plan content with dated tasks and progress statuses in both a list and a visual monthly calendar
- Select a calendar day to schedule a new item
- Edit planner tasks, change their dates and update their status
- Preview Markdown documents with headings, emphasis, lists, quotes and dividers
- Print a clean document layout or save it as PDF using the device print dialog
- Store up to 40 locally processed JPG/PNG/WebP images in the browser's IndexedDB library
- Insert local image references into Markdown documents and preview or print the embedded images
- Include saved images in JSON workspace backups and restore them with the rest of the project
- View a project dashboard with draft, folder and publishing-progress summaries
- Rename or replace library images without breaking existing document references
- Export a self-contained HTML document with referenced images embedded for offline opening or sharing
- Inspect browser storage usage and request persistent browser storage where supported
- See the last successful workspace backup recorded on the current device
- Keep working when Anna or an AI service is unavailable

Standalone drafts, planner items, custom templates and workspace backups are handled in the browser on the current device. Images are stored separately in IndexedDB and are included in version 2 JSON workspace backups. They are not automatically synchronized between devices or browser profiles. Export a JSON backup before clearing browser data or changing devices. The storage panel can show browser quota estimates and request persistent storage where supported, but browser approval is not guaranteed and does not replace external backups.

## Optional AI tools
- Generate video scripts, stories, social posts, product promotions, captions and structured ebooks
- Choose writing tones, video platforms and durations, target audiences and ebook sizes
- Save reusable brand profiles with verified business details, preferred voice and audience
- Maintain a product/service catalogue linked to saved brands
- Personalize generation with selected brand and product facts while retaining manual business details
- Refine generated drafts with focused actions
- Preserve original generated content separately from edited/refined content
- Save, reopen and delete AI drafts using browser storage and Anna host storage
- Copy the latest edited content and export current or saved drafts as branded PDFs
- Preserve factual safeguards, platform hashtag rules and ebook structure requirements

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

GitHub Actions installs the same pinned CLI version and runs both Anna validation commands alongside the app contract, package-layout, JavaScript syntax, JSON manifest, and Executa regression checks. A passing CI run does not replace hands-on browser/device testing or a real Anna-hosted invocation test.

## Local development

    anna-app dev

The standalone workspace works without an active Anna host connection. AI generation requires an active Anna host connection and the bundled Creator AI Executa. AI brand profiles and AI draft history may sync through Anna host storage; standalone workspace drafts and planner items remain local to the browser.

Review factual claims and personalize every AI-assisted draft before publishing.

## Copyright and licence

Copyright © 2026 Chiboy Godwin Pascal. All rights reserved for the original Pocket Creator AI materials authored by the project owner.

This repository is publicly viewable, but it is not released under an open-source licence. Public access does not grant general permission to commercially reuse, redistribute, or create derivative works from the owner's original materials.

See LICENSE for the proprietary licence terms. Third-party components remain subject to their respective licences.
