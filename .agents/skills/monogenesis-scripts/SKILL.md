---
name: monogenesis-scripts
description: Standard architecture and checklist for adding or updating writing-system scripts in monogenesis (/scripts/*). Always reference this skill when working on script keyboards, character modals, or stroke-order practice screens so every language stays consistent with Japanese and Khmer.
---

# monogenesis Scripts Architecture & Feature Parity

Every writing system in `monogenesis` MUST share the same consistent UX, visual language, and feature set as **Japanese** (`/scripts/japanese/...`) and **Khmer** (`/scripts/khmer/...`).

## 1. Required Features per Script
1. **iPhone-Style Interactive Keyboard Card** (`/scripts/<scriptId>`):
   - Uses `.khmer-kb-section`, `.khmer-kb-rows-container`, `.khmer-kb-row`, `.khmer-kb-key` so keys look and behave like a compact mobile/iPhone keyboard.
   - Supports `layer1` (default) and `layer2` (shifted via `SHIFT_KEY`) for shifted letters, diacritics, tone marks, or tense/upper forms.
   - Top-right header of the keyboard card MUST include the **`✍️ Practice →`** button linking to `/scripts/<scriptId>/practice` (matching Japanese & Khmer).
   - Every key token in `layer1` / `layer2` MUST exist in `*_CHAR_LOOKUP` (or be `''` / `'SHIFT_KEY'`), and combining marks MUST define `displayChar` (e.g. `◌ิ`, `◌́`) so they render cleanly.
2. **Character Detail Modal**:
   - Tapping any key opens `.char-action-overlay` showing the character, romanisation, type badge, pronunciation/usage notes, **`🔊` audio playback** via `speakText(char, langCode, btn)`, and **`✓ Mark as Remembered`** toggle.
   - **Never** add a microphone (`🎙️`) button to character modals.
3. **Interactive Practice Screen** (`/scripts/<scriptId>/practice`):
   - Rendered via `renderScriptPracticeScreen` (`screens/script-practice.js`) with:
     - Top header with `Keyboard & Characters` back button (`/scripts/<scriptId>`).
     - Section progress bars (`*_SECTIONS`) showing `unlearned/total` and current position pill.
     - Character banner with glyph, romanisation, `index/total` counter, and `Learned` checkbox.
     - Drawing canvas (`500×500`) with numbered stroke-order circles & directional arrows (`*_STROKE_ORDER`) when stroke paths are defined, or faint reference glyph tracing fallback when freehand.
     - `Prev`, `Clear`, `Next` buttons, `Stroke Order` toggle, and keyboard shortcuts (`←` / `→` / `C`).
4. **Progress Syncing**:
   - Store learned state under `${scriptId}-learned` in `localStorage` and notify `notifyScriptProgressChange` + `syncScriptsProgress()` so DynamoDB syncs automatically.

## 2. Files to Touch When Adding a New Script
1. `scripts/data/<scriptId>-data.js`: Export `*_ALPHABET`, `*_CHAR_LOOKUP`, `*_KEYBOARD_ROWS`, `*_SECTIONS`, and `*_STROKE_ORDER`.
2. `screens/scripts.js`: Add entry to `SCRIPT_LANGUAGES`.
3. `screens/script-info.js`: Register in `ALPHABET_SCRIPT_CONFIGS` (with `practiceHref: '/scripts/<scriptId>/practice'`).
4. `screens/script-practice.js`: Register in `SCRIPT_CONFIGS` (with `sections`, `strokeOrderData`, `storagePrefix`, `infoRoute`).
5. `app.js`: Add `<scriptId>` to `infoMatch`, `infoTitles`, `practiceMatch`, and `practiceTitles`.
6. `components/navbar.js`: Add `/scripts/<scriptId>/practice` to `getNavBackInfo()`.
7. Static HTML entry points (always use root-relative `/favicon.svg`, `/styles.css?v=...`, `/app.js?v=...`):
   - `scripts/<scriptId>/index.html`
   - `scripts/<scriptId>/practice/index.html`
8. Bump `?v=...` cache busters across all `.js` and `.html` files and run `node --test tests/*.test.mjs`.
