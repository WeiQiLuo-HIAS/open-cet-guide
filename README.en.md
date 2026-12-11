# OpenCET · Full-Cycle Bilingual Guide for CET-4 & CET-6

[简体中文](README.md) | [Full Guide & Deployment](docs/GUIDE.md) | [Changelog](CHANGELOG.md)

- 🌐 **Live Study Site**: https://weiqiluo-hias.github.io/open-cet-guide/
- 📱 **Standalone Single-File Demo**: https://weiqiluo-hias.github.io/open-cet-guide/demo/
- 📦 **GitHub Repository**: https://github.com/WeiQiLuo-HIAS/open-cet-guide

**OpenCET** is a **zero-dependency, privacy-first, open-source bilingual study companion** for China's College English Test (**CET-4 & CET-6**).

Organized into **5 study-timeline stages** based on remaining preparation time, it lets learners start immediately whether they have 6 months, 1 month, 1 week, or 48 hours left before exam day. It features **100% English-Chinese parallel content**, **offline click-to-lookup glossary**, **in-card multi-turn AI chat bubbles**, **free DeepSeek account / DSH / mobile App integration**, and **5-channel progress persistence**.

---

## Key Features

- **5 Study-Timeline Stages (Open & Learn Instantly)**
  1. **Stage 1 — Long-Term Foundation (90–180 days left)**: 16 high-frequency polysemy & academic verbs, 4-step long-sentence deconstruction, and Shadowing ear-training with a 12-week tracker.
  2. **Stage 2 — Mid-Term Intensive (45–90 days left)**: 4 core reading question patterns, 4-step intensive listening (CET-6 academic lecture vs. CET-4 news lead), writing grammar redlines + Phrase-Chunk Replacement Cards (Groups 1–5), and C-E syntax conversion.
  3. **Stage 3 — Final-Month Breakthrough (15–30 days left)**: Golden reverse exam sequence (`14.2 → 7.1 → Translation → 3.55 pts/q`) + 4-week review tracker, 14-minute paragraph matching with dual anchors, 4-POS suffix recognition, 4 classic exam trap diagnostics, Replacement Cards (Groups 6–10), and 3-layer translation drills.
  4. **Stage 4 — Final-Week Consolidation (3–7 days left)**: 7-day circadian & answer-sheet checklist, 7-sentence dual-track writing skeleton (`High-Score` + `Zero-Error Fallback`), 3 full bilingual essays with live word-counter, 45 life-or-death core words (filterable + AI story generator), and 10 plain-English translation pairs + 12 China-theme chunks.
  5. **Stage 5 — 48-Hour Sprint & Exam Sandbox (≤ 48 hours left)**: Day-2 emergency drills, Day-1 audio-stop Card-1 redline & closing inversion, 3-hour sprint sheet, **smart personal vocabulary review** (automatically aggregating unmastered + starred words), 6 Feynman self-checks, minute-by-minute CET-6/CET-4 exam timetables, and clean A4 print mode.
- **CET-6 / CET-4 Syllabus Switch & Optional Target Exam Date**: Dynamically adapts listening structure focus, essay target word count (`150–200` vs. `120–180`), and exam-hall timetables; optionally enter a target date to highlight the recommended stage.
- **100% Bilingual Content & On-Demand Drill Translations**: Parallel Chinese translations across all lessons, replacement cards, and essays; all practice drills and paragraph-matching tasks **hide Chinese translations by default** to keep real exam immersion (while dotted single-word lookup stays active). Click `👁️ 点击查看本题译文` per question, select an answer to auto-reveal translation & explanation, or toggle globally from the header (`练习译文：默认隐藏 / 全部显示`).
- **100% Offline Click-to-Lookup & Dual-Engine US/UK Pronunciation**: Built-in `CET_GLOSSARY` (1,300+ entries) and `CET_LEMMA_MAP` (1,000+ inflections). Clicking any dotted English word—even inside quiz options—opens phonetics, POS, Chinese meaning, usage pitfalls, and star-to-vocab without misclicking options. Includes dual-engine pronunciation (`playWordAudio`: online real-voice US/UK audio with `2000ms` timeout & automatic offline/sentence fallback to `window.speechSynthesis` at `rate = 0.92`), `🔊 美音` / `🔉 英音` / `🎧 点词自动读` / `🔊 朗读原句` inside the modal, plus `🔊` quick-speak buttons on every vocabulary card.
- **In-Card Multi-Turn AI Chat Bubbles**:
  - Inside the vocabulary card modal (`#vocabOverlay`), use 3 quick-ask capsules or type follow-up questions with automatic sentence-context extraction.
  - **Desktop Free DeepSeek Account via DSH**: Run `node scripts/dsh_bridge_server.js` (port `8097`) to auto-discover `~/.dsh/workbench-v2/runtime-endpoint.json` and bridge `/api/dsh-bridge/` / `/api/workbench-v2/` (reading `item.summary`) with zero API fees.
  - **Mobile Free DeepSeek App Launch**: Copies contextual prompt and triggers `deepseek://` via hidden `iframe` without leaving the study page.
  - **Optional Local API Key**: Stored strictly in `localStorage['opcet_ai_key_only']`—never exported into URL hashes, progress codes, cookies, or standalone HTML snapshots.
- **5-Channel Persistence & Auto Scroll Restore**: Saves state across `localStorage`, `IndexedDB`, `document.cookie`, `URL Hash #s=`, and `window.name`, restoring per-stage scroll position automatically and supporting `OPENCET-v1:...` progress code import/export.

---

## Quick Start

1. **Live Site / Offline Use**: Visit https://weiqiluo-hias.github.io/open-cet-guide/ (or standalone https://weiqiluo-hias.github.io/open-cet-guide/demo/), or clone and open `index.html` / [docs/demo/index.html](docs/demo/index.html) directly:
   ```bash
   git clone https://github.com/WeiQiLuo-HIAS/open-cet-guide.git
   ```
2. **Local Server + Free DSH AI Bridge**:
   ```bash
   node scripts/dsh_bridge_server.js
   ```
   Then visit `http://127.0.0.1:8097`.
3. **Automated GitHub Pages Deployment**:
   The repository ships with [.github/workflows/pages.yml](.github/workflows/pages.yml). Enable `Settings → Pages → Source: GitHub Actions` and push to `main` to automatically publish both `/` and `/demo/`.

## Verification & Build Gates

```bash
node scripts/audit_opensource.js
python scripts/build_portable.py
```

## License

[MIT](LICENSE)
