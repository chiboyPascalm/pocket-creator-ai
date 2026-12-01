# Pocket Creator AI

Pocket Creator AI is an AI-powered content studio for creators, small businesses, entrepreneurs and social media managers. AI generation and supported refinements run through Anna and the bundled Creator AI Executa tool; the app does not substitute templates when AI generation fails.

## Features
- Generate video scripts, stories, social posts, product promotions, captions and structured ebooks
- Choose writing tones, video platforms and durations, target audiences and ebook sizes
- Save reusable brand profiles with verified business details, preferred voice and audience
- Maintain a product/service catalogue linked to saved brands
- Personalize generation with selected brand and product facts while retaining manual business details
- Edit generated drafts directly
- Refine drafts by shortening, increasing energy, rewriting the opening hook, making the writing conversational, or improving clarity and flow
- Preserve original generated content separately from edited/refined content
- Save, reopen and delete drafts using browser storage and Anna host storage
- Copy the latest edited content and export current or saved drafts as branded PDFs
- Preserve factual safeguards, platform hashtag rules and ebook structure requirements
- Promotional refinements use deterministic transformations rather than free-form AI rewriting, to avoid introducing unsupported product claims

## Validation
Run the Executa unit tests:

```bash
python executas/creator-ai/test_promo_factual_guard.py
```

Validate the Anna app package:

```bash
anna-app validate
anna-app validate --strict
```

## Local development

```bash
anna-app dev
```

The app requires an active Anna host connection for AI generation and AI-assisted refinement. Saved profiles and drafts use browser storage and Anna host storage. When Anna storage is unavailable, local browser storage may remain available, but cross-session synchronization cannot be guaranteed.

Review factual claims and personalize every draft before publishing.

## Copyright and licence

Copyright © 2026 Chiboy Godwin Pascal. All rights reserved for the
original Pocket Creator AI materials authored by the project owner.

This repository is publicly viewable, but it is not released under an
open-source licence. Public access does not grant general permission
to commercially reuse, redistribute, or create derivative works from
the owner's original materials.

See [LICENSE](LICENSE) for the proprietary licence terms. Third-party
components remain subject to their respective licences.
