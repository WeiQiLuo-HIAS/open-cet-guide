# Changelog

All notable changes to **OpenCET** will be documented in this file.

## [v1.1.0] - 2026-12-11

### Added & Changed
- **Default-Hidden Drill Translations with On-Demand Reveal**: Set `defaultState.showDrillTrans` to `false` with one-time cache migration (`drillTransDefaultV2: true`) preserving all existing study progress. All practice drills and Stage 3 paragraph-matching cards hide Chinese translations by default while preserving dotted word-lookup, provide per-question `[👁️ 点击查看本题译文]` / `[🙈 隐藏本题译文]` toggles, auto-expand upon selecting an answer, and update the header toggle to `练习译文：默认隐藏` / `练习译文：全部显示`.
- **Dual-Engine Real-Voice Pronunciation (US / UK / Context Sentence)**: Added `playWordAudio(text, accent, triggerBtn)` using online `dict.youdao.com/dictvoice` for words/short phrases (with `2000ms` timeout & error fallback) and `window.speechSynthesis` (`en-US` / `en-GB`, `rate = 0.92`) for offline fallback and full-sentence reading. Added `[🔊 美音]`, `[🔉 英音]`, `[🎧 点词自动读：关/开]` (`state.autoSpeakWord`), and `[🔊 朗读原句]` inside the vocabulary modal, plus `[🔊]` quick-speak buttons across all Stage 1, Stage 4, and Stage 5 vocabulary cards.
- **Audit Gate Upgrade**: Updated `scripts/audit_opensource.js` to whitelist on-demand `dict.youdao.com/dictvoice` audio requests and verify legacy cache migration, default-hidden drill translations, and pronunciation button rendering.
- **GitHub Pages Auto-Deployment**: Added `.github/workflows/pages.yml` to automatically build `_site/` (both root site and `/demo/index.html` single-file demo with `.nojekyll`) on pushes to `main` and `workflow_dispatch`, and published official repository and GitHub Pages links in `README.md`, `README.en.md`, and `docs/GUIDE.md`.

## [v1.0.0] - 2026-12-10

### Added
- **5-Stage Timeline Architecture**: Complete CET-4 / CET-6 bilingual study curriculum organized by remaining preparation time (`1. 长线筑基 90~180天` / `2. 半程强化 45~90天` / `3. 考前1月 15~30天` / `4. 考前1周 3~7天` / `5. 考前2天 ≤48小时`), with desktop top step navigation and mobile `<=768px` 5-slot thumb bottom navigation.
- **Dual Syllabus & Optional Exam Countdown**: Top-bar `CET-6 / CET-4` toggle (adapts listening breakdown, essay target word count, and exam-hall minute-by-minute schedule) and optional target exam date picker with stage recommendation highlighting.
- **100% Bilingual & 100% Offline Click-to-Lookup**: Full Chinese translations for all passages, questions, options, replacement cards, essays, and chunks; built-in `CET_GLOSSARY` and `CET_LEMMA_MAP` covering 100.00% of non-basic English words with option anti-misclick protection.
- **In-Card Multi-Turn AI Chat Bubbles**: `#vocabOverlay` now embeds 3 quick-ask capsules, multi-turn conversation bubbles, and contextual follow-up input extracting the clicked word's surrounding sentence.
- **Free DeepSeek / DSH Bridge & App Launch**: Zero-dependency `scripts/dsh_bridge_server.js` (port `8097`) auto-discovering `~/.dsh/workbench-v2/runtime-endpoint.json` to proxy `/api/dsh-bridge/` and `/api/workbench-v2/` (reading `item.summary`), hidden `iframe` `deepseek://` mobile App launcher, plus optional local-only API Key (`localStorage['opcet_ai_key_only']`).
- **5-Channel Persistence & Scroll Recovery**: Real-time state sync across `localStorage`, `IndexedDB`, `document.cookie`, `URL Hash #s=`, and `window.name`, per-stage throttled scroll restoration, `OPENCET-v1:...` progress code copy/restore, and clean offline HTML export.
- **Open-Source Tooling & Gates**: Added `scripts/build_portable.py` (generating `docs/demo/index.html`), `scripts/audit_opensource.js`, `README.md`, `README.en.md`, `docs/GUIDE.md`, and MIT `LICENSE`.
