# Changelog

All notable changes to **OpenCET** will be documented in this file.

## [v1.2.0] - 2026-12-11

### Added & Changed
- **Zero-Privacy Authentic Blind-Listening Drills (Stage 2 & Stage 5)**:
  - Synthesized 5 full-length exam-style MP3 recordings (`audio/drill_l1.mp3`, `audio/drill_l2.mp3`, `audio/drill_l3.mp3`, `audio/drill_s5_l1.mp3`, `audio/drill_s5_l2.mp3`) with multi-accent voices (`en-US` / `en-GB` / `en-AU`) and full bilingual line-by-line `transcript` metadata (`isKey` highlights).
  - Embedded `.listen-player` controls (`▶ 播放录音` / `⏸ 暂停`, seekbar slider, time display, `↺ -5s`, `🔁 重听本题`, `0.85x / 1.0x / 1.15x` speed) directly inside listening drills in Stage 2 (`2-2`) and Stage 5 (`5-1`).
  - Hidden English transcript, spoken `Question:`, and A/B/C/D Chinese translations by default before answering (`is-hidden-transcript` & `is-hidden-trans`), with `[📜 查看听力英文原文与提问]` and `[👁️ 查看本题中文译文]` toggles and automatic full expansion + key-sentence highlighting upon answering.
- **Built-in 5-Track Bedtime Audio Player (`#bedtimeOverlay`)**:
  - Synthesized 5 zero-privacy, zero-fluff bedtime MP3 tracks (`audio/bedtime_01_vocab_a.mp3`, `audio/bedtime_02_vocab_b.mp3`, `audio/bedtime_03_listening.mp3`, `audio/bedtime_04_writing7.mp3`, `audio/bedtime_05_trans12.mp3`) featuring fast, direct Chinese definitions (`16kHz` with standard 288-byte MPEG-2 Mono Xing headers) and pure-English listening excerpts (`24kHz` 64kbps).
  - Added `🌙 睡前磨耳朵` top-bar button and Stage 4 / Stage 5 entry cards with 5-track playlist switching, sequential/single-track loop, `0.85x / 1.0x / 1.15x` speed, sleep timer (`不定时` / `播完本首` / `10分钟` / `20分钟` / `30分钟` auto-pause & mute), dark eye-care toggle, `navigator.mediaSession` lock-screen controls, collapsible bilingual lyrics supporting `.cet-word` click-to-lookup (`#vocabOverlay` `z-index: 105` above `#bedtimeOverlay`), and strict mutual exclusion across all three audio channels.
- **100.00% Offline Glossary Coverage**: Expanded `CET_GLOSSARY` and `CET_LEMMA_MAP` to cover 100.00% of non-basic English words across all new listening transcripts and bedtime lyrics.
- **Tooling, Portable Packaging & GitHub Pages**:
  - Added `scripts/generate_audio.py` and `audio/manifest.json`.
  - Updated `scripts/dsh_bridge_server.js` with `.mp3` MIME type and HTTP `Range` (`206 Partial Content` + `Accept-Ranges: bytes`) seek support.
  - Updated `scripts/build_portable.py` to inline all `audio/*.mp3` tracks into `window.CET_EMBEDDED_AUDIO` inside `docs/demo/index.html` for full offline playback via `resolveAudioSrc(path)`.
  - Updated `.github/workflows/pages.yml` (preserving the 2-job `build` + `deploy` architecture) to copy `audio/` into `_site/audio`.
  - Expanded `scripts/audit_opensource.js` to validate all MP3 files, blind-listening defaults, bedtime player rendering, mutual audio exclusion, and countdown timer auto-pause/mute behavior.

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
