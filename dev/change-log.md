# dev/change-log.md - Revision History

## [2.0.0-105 / Package 160] - 2026-12-04
- **Flask Engine Scope:** Marked `Engines/PY/` as ON HALT across root `README.md`, `Shadow_Link_Awakeing/README.md`, `AGENTS.md`, and `Engines/PY/README.md`. Active parity scoped to React/TS, Vanilla JS, and Experimental Standalone.
- **Dev Tools Security Hardening:** Fixed path traversal in `Asset_Manager/app.py` (`/api/view/game`, `/api/view/source`) with `realpath` + `commonpath` jailing; locked `/api/recompile` to `TRUSTED_GAME_ROOT` to eliminate chained RCE; enforced strict basename + `.105/.105a.bejson` validation and directory jailing in `Map_Editor/app.py` (`/api/chunk`, `/api/chunk/save`), syncing saves to both `game_data/raw/chunks/` and `public/data/chunks/`.
- **Cross-Engine Parity (React/TS, Vanilla JS, Experimental):** Registered `shadow_crossbow` in JS `itemRegistry` (35 dmg, 12.0 knockback, 38f cooldown, crimson/white bolt) and added distinct `'bolt'` projectile handling in React `GameViewport.tsx`; wired real `playerArrows` ammo consumption in `Compile.py`; froze physics/movement/AI/actions on `isGameOver` across all 3 engines and wired `START` respawn in `src/App.tsx`; fixed `isDebugMode` desync on realm warps and synced `SettingsModal.tsx` state on open.
- **Bottom-Left World Map (`Sector 0x38`):** Fixed missing column-0 `chk_uuid` header across all 16 copies of `overworld_grid_chunk_{0_2,1_2,0_3,1_3}.105a.bejson` (14 Fields == 14 Values); integrated `getOverworldSector38Tile`, `castle_exterior` tiles (`20`–`23`), `CASTLE EXT.` 8x8 map label, and `CASTLE 0x38` debug warp across React/TS, Vanilla JS, and recompiled `standalone-game.html`.

## [2.0.0-105 / Package 156] - 2026-11-21
- Cleanup only, no behavior change. Removed `public/assets/aistudio/` (10 unreferenced files, about 6.9 MB), orphan components `GameHUD.tsx` and `HorizToolbar.tsx`, 20 unused imports across 6 components, dead state `bundleSize`/`chunkDocSize` in `FlaskSystemModal.tsx`, and unused private fields `boxPoolA`/`boxPoolB` in `physicsEngine.ts`.
- Header Version/Relational_ID bumped on the 7 touched source files. No library, data, config or Python file was modified.
- Verified: `tsc --noEmit` clean before and after; `vite build` OK before and after; every copied `dist/data/**` and `dist/config/**` file hash-identical to baseline; JS bundle 516,233 -> 515,999 B.
- Flagged for decision (see dev/dead_code.md): 12 unreferenced `lib_bejson_gamingss2_engine_*.ts` libraries, 12 duplicate `lib_js` Core copies, 5 unused props/params.

## [2.0.0-105 / Package 155] - 2026-11-15
- Extracted `BejsonCoreEngine` and the `bejsonCore` singleton out of the top-level `src/lib/lib_js/lib_bejson_Core_bejson_core.js` (where they had been appended to a frozen Core file) into the new non-frozen module `src/lib/lib_js/lib_bejson_Gaming_core_adapter.js`. Class body moved verbatim; the adapter also republishes `window.BEJSON.bejsonCore` / `.BejsonCoreEngine`, which the Core copy used to publish.
- Re-pointed the two import sites to the adapter: `Engines/JS/main.js` and `src/lib/lib_js/lib_bejson_Gaming_engine.js`. Both resolve to the same file, so they share one singleton and one field-map cache.
- The top-level Core copy no longer exports `BejsonCoreEngine` / `bejsonCore`; it is now the canonical `Core/` code plus its pre-existing ESM export footer and one comment line.
- `AGENTS.md`: added "JS Library Layout & Core Immutability" section (frozen Core mirror, adapter pattern, single shared singleton, no duplicate library trees, open items) and a status line. `GEMINI.md`: added the adapter bullet.
- Verified: `node --check` on the adapter, Core copy, Gaming engine, `main.js` and every file in `lib_js/` and `lib_js/Core/` (0 failures); 23 behavior-equivalence cases old class vs adapter (all equal); Gaming engine imports under Node; `Compile.py --batch` output unchanged; Python modules compile. Not verified: in-browser rendering (no browser in this environment).
- Open, awaiting decision: delete the 12 duplicate top-level `lib_bejson_Core_*.js` files; TS-side `BejsonCoreEngine` inside `src/lib/lib_bejson_Core_bejson_core.ts`; Termux shebangs in `server_manager.py` / `run.sh` (changed to `/usr/bin/env` in V154).

## [2.0.0-105 / Package 154] - 2026-11-13
- Policy remediation (§2): every `print()` in `app.py`, `server_manager.py`, `Compile.py` and `data_chunker.py` replaced with the standard `logging` module. Interactive menu/banner rendering uses a `_ui()` stdout writer, not logging. `app.py` now logs with timestamps/levels into `server.log`.
- `Compile.py`: menu option 2 used `os.system` with an unquoted interpolated path and a hardcoded `python3`; now `subprocess.run([sys.executable, path])`.
- Shebangs in `server_manager.py` and `run.sh` changed from the hardcoded Termux path to `/usr/bin/env` (portable, still works in Termux).
- `AGENTS.md`: "MFDB 132" corrected to "MFDB 105a" (matches `game_data/raw/manifest/105a.mfdb.bejson`).
- Removed `public/js/`: stale, unreferenced pre-restructure copy of the JS engine (superseded by `Engines/JS/`).
- Added `dev/security-notes.md`. Bumped file headers/RELATIONAL_IDs on all modified Python files.
- Verified: py_compile; `Compile.py --batch` output byte-identical to V153; chunker; compiler and launcher menus; launcher start/status/log/stop/failed-start; Flask smoke (200 on `/`, `/api/data/config`, `/api/data/bundle`).

## [2.0.0-105 / Package 153] - 2026-11-13
- Recorded post-V152 engine work: Flask launcher (`Engines/PY/server_manager.py`, `run.sh`, `app.py` --host/--port/--no-browser, debug off), mobile viewport/room-control UI in `Engines/JS/index.html` and the standalone template in `Compile.py`, updates to `GameViewport.tsx`, `GamepadDeck.tsx`, the `gamingss2` map libs (TS + new JS port), `lib_bejson_Gaming_engine.js`, `lib_bejson_Gaming_projectile_physics.js`, and Playwright screenshots under `Images/`.
- `server_manager.py` fixes: start now waits for the app's own `/api/data/config` to answer (previously printed "started" and opened the browser even if `app.py` crashed, e.g. port in use); on failure it stops the child, clears the PID file and prints the log tail. `is_running` no longer treats PermissionError as "not running" and checks `/proc/<pid>/cmdline` against `app.py` to survive PID reuse. Log file handle is closed in the parent.
- `AGENTS.md`: fixed broken headings (`##URGENT`, split `Part 1`), fenced the directory tree, added missing section markers, corrected typos (INSTRUCTONS, JS_Emgine -> JS_Engine), stamped Part 1 as completed in V152.
- Removed duplicate `Images/JS_Emgine/` (byte-identical to `Images/JS_Engine/`). Added `.gitignore` (node_modules, __pycache__, server pid/log).
- Verified: py_compile, `tsc --noEmit` clean, node syntax check on engine + libs, `Compile.py --batch` output identical to shipped bundle/html, Flask smoke (200 on `/`, `/api/data/config`, `/api/data/bundle`), launcher start / duplicate-start refusal / stop / failed-start paths.

## [2.0.0-105 / Package 152] - 2026-11-12
- Restructured engine locations to the AGENTS.md Part 1 layout: `js/` -> `Engines/JS/`; `Gaming/PY/engine/` -> `Engines/PY/`; `Gaming/PY/compiler/` -> `Engines/Experimental/Compiler/` (`compiler.py` renamed `Compile.py`); compiled artifacts -> `Engines/Experimental/Compiled/` (`standalone_game.html` renamed `standalone-game.html`). `Gaming/` removed.
- Added root `game_data/raw/` (20 BEJSON datasets, identical to `public/data/`, which is retained for the React client). Each engine now has its own `config.json` routing relatively to it (`Engines/JS`, `Engines/PY`, `Engines/Experimental/Compiler`).
- `Engines/JS/main.js`: library imports re-based to `../../src/lib/lib_js/`; dataset URLs now resolve from `config.json` `raw_data_path` instead of hardcoded `/data/...`.
- `Engines/PY/app.py`: reads its own `config.json`, imports `Compile`, resolves compiled output relative to the engine. `Compile.py` / `data_chunker.py` defaults re-pointed to `game_data/raw` and `../Compiled`.
- `FlaskSystemModal.tsx` / `server.ts` / `GEMINI.md`: updated paths, labels and the export ZIP layout (`Engines/PY`, `Engines/Experimental/{Compiler,Compiled}`, `game_data/raw`).
- Verified: py_compile, `Compile.py --batch` (20 datasets), chunker, Flask test client (`/`, `/api/data/config`, `/api/data/bundle`), JS syntax + import/data path resolution.

## [2.0.0-105 / Package 143] - 2026-11-10
- Conducted full hostile audit and final engine hardening across TypeScript (`GameViewport.tsx`), Vanilla JavaScript (`/js/main.js`), and Single-File HTML standalone game generator (`FlaskSystemModal.tsx`).
- Standardized frustum tile grid rendering (`16px` tile unit, outer boundary walls, alternating grass tiles `#2e7d32` / `#256628`, grass tufts `#4caf50`, crimson crest flowers `#DE2626`, obsidian pillars `#09090b` / `#DE2626`, and Ganon Sanctuary platform `#7f1d1d`).
- Verified 100% feature and visual scale parity across all 3 execution targets (`448x448` square aspect resolution / `1.25x` camera zoom scale).
- Updated `bejson_project.json` versioning ledger to Version 1.0.43 / Package 143.

## [2.0.0-105 / Package 142] - 2026-11-10
- Upgraded sword slashing physics, directional vector knockback calculation (`8.5` force normal slash / `14.0` force 360° spin / `16.0` force bomb detonation), and AABB object collision control across both TS (React) and JS engines.
- Implemented smooth corner-sliding box physics (`physicsEngine`) around solid wall boundaries, pillars, and pots/bushes to prevent snagging on tight corners.
- Standardized game maps, 16px tile unit frustum grid rendering (alternating grass tiles `#2e7d32` / `#256628`, `#4caf50` grass tufts, `#DE2626` crimson flowers, stone brick boundary walls), and `1.25x` camera zoom scale between TS (`GameViewport.tsx`) and JS (`/js/main.js`).
- Updated `bejson_project.json` versioning ledger to Version 1.0.42 / Package 142.

## [2.0.0-105 / Package 141] - 2026-11-10
- Confirmed and hardened the multi-file Vanilla JavaScript architecture for standard web browsers (`/js/index.html` & `/js/main.js`).
- Modular ES modules in `/js/main.js` import directly from `../src/lib/lib_js/` (`lib_bejson_Core_bejson_core.js`, `lib_bejson_Gaming_engine.js`, `lib_bejson_Gaming_shadow_engine.js`, `lib_bejson_Gaming_physics_engine.js`, `lib_bejson_Gaming_projectile_physics.js`, `lib_bejson_Gaming_screen_effects.js`).
- Updated `bejson_project.json` versioning ledger to Version 1.0.41 / Package 141.

## [2.0.0-105 / Package 140] - 2026-11-10
- Achieved 100% absolute feature and simulation parity in the Vanilla JavaScript engine mirror (`/js/main.js`).
- Integrated procedural Web Audio retro synthesizer SFX engine (`playSfxTone` for slash, spin attack, pot break, bush cut, hit, enemy death, player hurt, rupee/heart chimes, boomerang).
- Added destructible pots & bushes with dropped item pickup mechanics (`rupees`, `hearts`, `bombs`, `arrows`).
- Added enemy mob AI chasing & 2D vector knockback physics with friction impulse decay (`physicsEngine`).
- Implemented Y-Button item abilities (Boomerang trajectory & pickup retrieval, Dark Bow arrows, Dark Bombs detonation).
- Added 2.5D Top-to-Bottom depth Y-sorting render queue sorting entities before rendering pass.
- Updated library imports to relative paths (`../src/lib/lib_js/...`) per policy §4.8.
- Updated `bejson_project.json` versioning ledger to Version 1.0.40 / Package 140.

## [2.0.0-105 / Package 139] - 2026-11-10
- Synchronized viewport scale, aspect ratio, tile unit sizing (`16px`), level world dimensions (`1024x1024px`), camera zoom scale (`1.25x`), and centered camera follow across React `GameViewport.tsx`, Vanilla JS Mirror (`/js/main.js` & `/js/index.html`), and standalone single-file HTML game generator (`FlaskSystemModal.tsx`).
- Standardized canvas resolution to `448x448` square aspect ratio with pixelated rendering across all 3 execution targets.
- Updated `bejson_project.json` versioning ledger to Version 1.0.39 / Package 139.

## [2.0.0-105 / Package 138] - 2026-11-05
- Fixed character sprite visibility bug in `sprites_manifest.105a.bejson` by replacing pure black `#000000` body paths in `shadow_link_sheet` SVG with high-visibility obsidian slate (`#1e1e2d`), dark grey tunic details (`#14141f`), crimson tunic belt (`#DE2626`), glowing eyes (`#f87171`), and white boots (`#ffffff`).
- Upgraded `standalone_game.html` in `FlaskSystemModal.tsx` to ingest and decode BEJSON tilemap chunk matrices (`cave_chunk_0_0`) directly from embedded bundle (`EMBEDDED_BEJSON_BUNDLE.Datasets`), rendering true cavern walls, stone floors, water hazards, and red crest accents.
- Preserved 2.5D layer ordering: when facing `UP`, shield is rendered behind Link's back before body/head; when facing `DOWN`, `LEFT`, or `RIGHT`, shield is rendered in front.
- Updated `bejson_project.json` versioning ledger to Version 1.0.38 / Package 138.

## [2.0.0-105 / Package 137] - 2026-11-02
- Decoupled all sound effect and BGM specs into BEJSON 105 frequency matrices (`audio_manifest.105a.bejson`).
- Defined explicit SFX frequency data types in BEJSON: `aud_waveform_type` (`sawtooth`, `square`, `triangle`, `sine`, `noise`), `aud_start_freq_hz`, `aud_end_freq_hz`, `aud_frequency_ramp_type`, `aud_filter_type`, `aud_filter_cutoff_hz`, `aud_filter_q_factor`, and `aud_note_sequence_json`.
- Updated `SoundEngine.ts` to ingest BEJSON sound frequency tables via $O(1)$ Field Map Cache with boundary-layer whitespace sanitization.
- Updated `bejson_project.json` versioning ledger to Version 1.0.37 / Package 137.

## [2.0.0-105 / Package 136] - 2026-11-02
- Refined, optimized, hardened, and remediated the Web Audio synthesis engine (`soundEngine.ts`).
- Pre-generated a 1-second white noise buffer for procedural retro sound effects:
  - `playPotBreakSFX()`: Bandpass noise filter crunch.
  - `playBushCutSFX()`: Highpass noise leaf rustle.
  - `playEnemyDeathSFX()`: Disintegration noise burst with descending tone.
  - `playPlayerHurtSFX()`: Punchy thud with low frequency drop.
  - `playHeartPickupSFX()`: Classic Zelda dual-note heart chime (E5 -> G5).
  - `playRupeePickupSFX()`: Dual-note rupee chime (B5 -> E6).
  - `playBoomerangSFX()`: Pitch-modulated whirring boomerang rotation SFX.
  - `startChargeSFX()` / `stopChargeSFX()`: Looping rising energy hum while holding B button.
- Hardened Web Audio context initialization against browser autoplay restriction policies with automatic click/keydown/touch event unlocks.
- Added Master, Music, and SFX volume controls with persistent `localStorage` saving.
- Updated `GameViewport.tsx` to trigger specific sound effects across all gameplay events.
- Updated `bejson_project.json` versioning ledger to Version 1.0.36 / Package 136.

## [2.0.0-105 / Package 135] - 2026-11-02
- Refactored System Menu Tab 2 (`2. AI Architect`) in `FlaskSystemModal.tsx` into a sleek single-column chat client window.
- Removed left-hand side panel ("INGESTED GAME CONTEXT" & vertical preset button stack).
- Added top-docked control bar featuring a Preset Prompt Combo Box dropdown (`<select>`), a **Send Preset** button, model selector dropdown, and real-time status indicator badge.
- Maintained minimal padding and zero-fluff layout discipline.
- Updated `bejson_project.json` versioning ledger to Version 1.0.35 / Package 135.

## [2.0.0-105 / Package 134] - 2026-11-02
- Completely removed `LAUNCH AI ARCHITECT ADVISOR` buttons from the title screen (`IntroStartScreen.tsx`) and Meta-UI modal (`MetaUIModal.tsx`).
- Made the **AI Architect** accessible strictly via the **System Menu** (`FlaskSystemModal.tsx` Tab 2).
- Redesigned the System Menu Switch on `IntroStartScreen.tsx` with a clean RED (`OFF`) / GREEN (`ON`) LED status light indicator.
- Updated `bejson_project.json` versioning ledger to Version 1.0.34 / Package 134.

## [2.0.0-105 / Package 133] - 2026-11-02
- Stripped paragraph descriptions from the downloads section in `FlaskSystemModal.tsx`.
- Refactored downloads into an ultra-compact, high-density 3-column list with direct single-click `Get` action buttons.
- Updated `bejson_project.json` versioning ledger to Version 1.0.33 / Package 133.

## [2.0.0-105 / Package 132] - 2026-11-02
- Streamlined System Menu (`FlaskSystemModal.tsx`) header title strictly to **SYSTEM MENU**.
- Renamed system tabs for minimal, purpose-driven clarity: `1. Compiler & Downloads`, `2. AI Architect`, `3. Options`.
- Refactored floating trigger button in `App.tsx` into a single, compact **SYSTEM MENU** button.
- Applied minimal padding and zero-fluff styling across system modal layouts.
- Updated `bejson_project.json` versioning ledger to Version 1.0.32 / Package 132.

## [2.0.0-105 / Package 131] - 2026-11-02
- Co-located the Gemini AI Engine & BEJSON Architect Advisor directly inside the System Menu (`FlaskSystemModal.tsx`) as Tab 2.
- Resolved overlay z-index conflicts and floating window clutter by replacing the separate floating AI Advisor button with a single, unified System Menu trigger.
- Added explicit Close controls to `FlaskSystemModal.tsx` (prominent `X` header button and `CLOSE SYSTEM MENU` footer action button).
- Updated `App.tsx` and `bejson_project.json` versioning ledger to Version 1.0.31 / Package 131.

## [2.0.0-105 / Package 130] - 2026-11-02
- Scaled Gamepad Deck (`GamepadDeck.tsx` & `standalone_game.html`):
  - Enlarged action buttons (X, Y, A, B) to `w-10 h-10` in a `w-32 h-32` cluster.
  - Stacked SELECT and START buttons vertically in the center column.
  - Removed text labels below touch joystick and action deck for a clean, uncluttered layout.
- Added full parity title/intro screen overlay in `standalone_game.html` ("SHADOW LINK", "START GAME" button) while strictly excluding system menu toggles or compiler options from the offline build.
- Updated `AGENTS.md` mandates with gamepad layout and standalone intro parity rules.
- Bumped `bejson_project.json` versioning ledger to Version 1.0.30 / Package 130.

## [2.0.0-105 / Package 129] - 2026-11-02
- Removed obsolete live parity tab/runner and implemented **Gemini AI Engine & BEJSON Architect Advisor** (`AiDebugAdvisorModal.tsx`).
- Created server-side Express API route `/api/gemini/advisor` in `server.ts` utilizing `@google/genai` with default model `gemini-3.6-flash`.
- Automatically embedded full codebase context in Gemini Advisor queries (BEJSON 105 data matrices, `lib_bejson_gamingss2_engine` TS & JS libraries, offline compiler targets).
- Refactored System Menu (`FlaskSystemModal.tsx`), Settings (`SettingsModal.tsx`), and Advisor into full-screen overlays with seamless, dark transparent borders (`border border-white/10`) and clean minimal padding.
- Updated `bejson_project.json` versioning ledger to Version 1.0.29 / Package 129.

## [2.0.0-105 / Package 128] - 2026-11-02
- Implemented **Sword Slasher 2 (SS2)** modular engine architecture transition:
  - Created 18 domain-specific extension libraries in `src/lib/` under the `lib_bejson_gamingss2_engine` family (`core`, `physics`, `map`, `input`, `state`, `hud`, `menu`, `settings`, `intro`, `items`, `inventory`, `dialog`, `events`, `effects`, `quests`, `player`, `animations`, `errors`).
  - Created 1:1 JavaScript mirror libraries in `src/lib/lib_js/` and `/public/js/lib/`.
  - Enforced full separation of concerns between raw BEJSON game datasets (`game_data/raw/`) and simulation engine code.
- Updated `AGENTS.md` mandates with SS2 goals, separation of concerns rules, and roadmap.
- Updated `bejson_project.json` versioning ledger to Version 1.0.28 / Package 128.

## [2.0.0-105 / Package 127] - 2026-11-02
- Structured the offline Python/Flask system and ZIP package into three dedicated top-level root folders:
  - `engine/`: Flask Web Engine & API Server (`app.py`, `requirements.txt`, `README.md`).
  - `game_data/`: Raw BEJSON tables (`game_data/raw/`) and compiled chunks (`game_data/compiled/`).
  - `compiler/`: Interactive compiler CLI menu (`compiler.py`), BEJSON chunker (`data_chunker.py`), and persistent configuration (`config.json`).
- Configured persistent relative pathing in `compiler/config.json` pointing to roots: `"engine_path": "../engine"`, `"game_data_path": "../game_data"`, `"raw_data_path": "../game_data/raw"`, `"compiled_data_path": "../game_data/compiled"`.
- Built interactive CLI menu in `compiler/compiler.py` with relative path resolutions.
- Synchronized client-side ZIP bundler in `src/components/FlaskSystemModal.tsx` (`handleDownloadCompleteFlaskZip`) to output `Sword_Slasher_RPG_Engine_And_Data_Package.zip` matching this 3-folder layout.
- Updated `bejson_project.json` versioning ledger to Version 1.0.27 / Package 127.

## [2.0.0-105 / Package 126] - 2026-11-02
- Synchronized the JavaScript standalone engine viewport and camera tracking 1:1 with the React engine (`zoomScale = 1.25` centered on player `px, py`).
- Populated `spr_image_source_data_uri` in `/public/data/sprites/sprites_manifest.105a.bejson` with inline SVG data URIs for all characters (`shadow_link_sheet`, `ganon_sheet`, `zelda_sheet`, `hermit_npc_sheet`, `slime_sheet`, `guard_sheet`).
- Updated `Gaming/PY/compiler.py` and `src/components/FlaskSystemModal.tsx` standalone HTML game engine templates to parse SVG sprite assets from the embedded BEJSON dataset chunk and execute centered camera tracking at 1.25x zoom scale.
- Updated `bejson_project.json` versioning ledger to Version 1.0.26 / Package 126.

## [2.0.0-105 / Package 125] - 2026-11-01
- Synchronized single-file HTML game export template in `src/components/FlaskSystemModal.tsx` (`handleDownloadStandaloneHtmlGame`) to match `Gaming/PY/compiler.py` 1:1.
- Embedded full Virtual Touch Gamepad Deck into `standalone_game.html`:
  - 360° Touch Analog Joystick with dynamic knob vector tracking and 8px deadzone filtering.
  - SELECT and START pill action buttons.
  - Action Deck cluster buttons (X: Sheathe/Unsheathe, Y: Throw Boomerang, B: Sword Slash / Whirling Blade Spin Attack, A: Pickup/Interact).
- Integrated complete engine replica features in single-file HTML executable:
  - 2.5D layer ordering (Shadow Link torso/head rendered *over* shield when facing UP so shield is mounted behind him; shield rendered in front when facing DOWN/LEFT/RIGHT).
  - Boomerang return & crush-through physics, dropped heart items, stateful enemy pursuit AI, hurt flashing, and vector knockback impulses.
- Updated `bejson_project.json` versioning ledger to Version 1.0.25 / Package 125.

## [2.0.0-105 / Package 124] - 2026-11-01
- Updated `AGENTS.md` with explicit architectural role mandates:
  - Declared Python/Flask (`Gaming/PY/`) as the **experimental testing engine and system** used to build, simulate, and verify game mechanics and BEJSON data tables during development.
  - Declared single-file HTML compilation (`standalone_game.html`) with injected BEJSON chunk payloads as the **ultimate deliverable target** for 100% offline, serverless browser execution.
- Updated `bejson_project.json` versioning ledger to Version 1.0.24 / Package 124.

## [2.0.0-105 / Package 123] - 2026-11-01
- Updated `AGENTS.md` Primary Objective section with the ultimate mandate:
  - Serialize and chunk all raw BEJSON 105 data matrices using the BEJSON chunker (`lib_bejson_Gaming_data_chunker` / `data_chunker.py`).
  - Inject the chunk directly into a pre-made templated JavaScript HTML game file (`standalone_game.html`).
  - Upon chunk injection, the entire **Sword Slasher RPG: Shadow Link's Awakening** simulation engine runs natively as a single self-contained offline runnable HTML file.
- Updated `bejson_project.json` versioning ledger to Version 1.0.23 / Package 123.

## [2.0.0-105 / Package 122] - 2026-11-01
- Streamlined `FlaskSystemModal.tsx` completely by consolidating multi-tab clutter into a clean, logical 2-Tab interface:
  - Tab 1: **Compiler & Consolidated Downloads List**
  - Tab 2: **Configuration & Paths**
- Added **Single-File HTML Game Compiler** capability (`standalone_game.html`): injects the JS game engine and BEJSON chunk dataset directly into a single, standalone `.html` file that can be saved and played directly in any browser offline!
- Updated Python compiler `Gaming/PY/compiler.py` to also build `standalone_game.html` alongside `compiled_game_bundle.105.bejson`.
- Consolidated all offline download options into a single, compact card list (HTML game, Full ZIP bundle, single-file BEJSON bundle, MFDB chunk text container, Python scripts, and raw data matrix tables).
- Updated `bejson_project.json` versioning ledger to Version 1.0.22 / Package 122.

## [2.0.0-105 / Package 121] - 2026-11-01
- Created standalone Python Flask web server app `Gaming/PY/app.py` for serving game endpoints, health checks, and compiled datasets offline.
- Created `Gaming/PY/requirements.txt` and `Gaming/PY/README.md` quickstart setup documentation.
- Integrated `JSZip` client bundling in `FlaskSystemModal.tsx` via `handleDownloadCompleteFlaskZip`.
- Added **"Download Full Package (.zip)"** header button and Tab action controls that dynamically generate a single, ready-to-run ZIP container (`Flask_Engine_And_BEJSON_Data_Package.zip`) containing:
  - `Gaming/PY/app.py`, `compiler.py`, `data_chunker.py`, `config.json`, `requirements.txt`, `README.md`
  - `Gaming/PY/data/compiled/compiled_game_bundle.105.bejson` (pre-compiled single-file dataset)
  - `Gaming/PY/data/compiled/Chunked_Engine_Data.104a.bejson.txt` (pre-compiled native MFDB chunk container)
  - All 20 raw BEJSON data matrix files inside `Gaming/PY/data/raw/`.
- Updated `bejson_project.json` versioning ledger to Version 1.0.21 / Package 121.

## [2.0.0-105 / Package 120] - 2026-11-01
- Optimized `FlaskSystemModal.tsx` vertical layout framing (`max-h-[88vh]` viewport container with inner `flex-1 overflow-y-auto` scrollable tab body).
- Added Tab 2 `Settings & Configuration` panel in `FlaskSystemModal.tsx` with browser `localStorage` persistence for Python `config.json` pathing parameters (`use_external_raw`, `use_external_raw_lib`, `use_external_compiled`), target compiled filename, Python interpreter, Flask port/host settings, and `[ ] Enable External Custom Keys` security rules.
- Synchronized settings state so that saving config in Tab 2 updates `localStorage.setItem('BEJSON_FLASK_CONFIG', ...)` and generates updated `config.json` downloads.
- Updated `bejson_project.json` versioning ledger to Version 1.0.20 / Package 120.

## [2.0.0-105 / Package 119] - 2026-11-01
- Created custom BEJSON native game engine data chunker library `lib_bejson_Gaming_data_chunker.ts` (`src/lib/lib_bejson_Gaming_data_chunker.ts`).
- Created 1:1 JavaScript mirrors in `src/lib/lib_js/lib_bejson_Gaming_data_chunker.js` and `/public/js/lib/lib_bejson_Gaming_data_chunker.js`.
- Implemented Python CLI tool `Gaming/PY/data_chunker.py` with Manifest MFDB metadata container capabilities, SHA-1 hash calculation, and $O(1)$ field map caching.
- Added Tab 5 `BEJSON MFDB Chunker` to `FlaskSystemModal.tsx` for browser-side chunk payload generation, container inspection, and direct downloads.
- Updated `bejson_project.json` versioning ledger to Version 1.0.19 / Package 119.

## [2.0.0-105 / Package 118] - 2026-11-01
- Verified directory structure `Gaming/PY/data/{compiled,raw,lib}` and executed `Gaming/PY/compiler.py` to generate compiled BEJSON dataset chunk `Gaming/PY/data/compiled/compiled_game_bundle.105.bejson`.
- Added a Flask Parity System Switch toggle on the Start Menu (`IntroStartScreen.tsx`).
- Implemented a floating action button on screen (with glowing outline, terminal badge, and animated icon) when the system switch is enabled.
- Built full-screen multi-tab dialog window `FlaskSystemModal.tsx` for running `Gaming/PY/compiler.py`, inspecting compiled bundle `compiled_game_bundle.105.bejson`, downloading `compiler.py` and `config.json`, downloading raw BEJSON data matrix tables, and reviewing the Python/Flask parity architecture specs.
- Updated `bejson_project.json` versioning ledger to Version 1.0.18 / Package 118.

## [2.0.0-105 / Package 117] - 2026-11-01
- Created dedicated Viewport family library `lib_bejson_Viewport_sprites.ts` (`src/lib/lib_bejson_Viewport_sprites.ts`) for 2.5D top-down 4-directional sprite perspective calculations.
- Solidified equipment mounting rules (`determineEquipmentLayer`), 4-directional hand/back attachment anchors (`calculateHandPositions`), and transform mapping (`calculateAttachmentTransform`).
- Created 1:1 JavaScript mirrors in `src/lib/lib_js/lib_bejson_Viewport_sprites.js` and `/public/js/lib/lib_bejson_Viewport_sprites.js`.
- Integrated `spritePerspectiveEngine` into `src/components/GameViewport.tsx` for dynamic equipment layer ordering.
- Updated `bejson_project.json` versioning ledger to Version 1.0.17 / Package 117.

## [2.0.0-105 / Package 116] - 2026-11-01
- Refactored player character rendering layer order so that when facing `UP` (looking away from the camera), the mounted/held shield is rendered *before* Shadow Link's body (boots, tunic, belt, cap, and head).
- Rendering Link's tunic and head over the shield when facing `UP` causes the player's torso to clip and overlay the shield, achieving perfect 2.5D depth perspective where the player body is in front of the camera and the shield is mounted/held behind him.
- When facing `DOWN`, the shield continues to render *after* the body, keeping it in front of Link's chest/hand.
- Synchronized layer ordering logic across React engine (`GameViewport.tsx`) and Vanilla JS Parity mirrors (`/public/js/main.js` & `/js/main.js`).
- Re-compiled single-file BEJSON dataset bundle (`python3 Gaming/PY/compiler.py`) and updated `bejson_project.json` versioning ledger to 1.0.16 / Package 116.

## [2.0.0-105 / Package 115] - 2026-11-01
- Implemented object collision bounding box physics for boomerangs (`checkBoomerangObjectCollisions`).
- Added schema flags and physics attributes in BEJSON `object_rules.105.bejson`: `rule_is_breakable_flag`, `rule_causes_boomerang_return_flag`, and `rule_boomerang_crush_through_flag`.
- Solid non-breakable objects (outer cavern walls, chests, solid obstacles) trigger an **early return** for boomerangs, reversing their trajectory instantly into homing return mode.
- Breakable objects (clay pots, dark bushes) allow boomerangs to **crush through** them without stopping, destroying the prop and spawning drops while maintaining outward trajectory.
- Updated `bejson_project.json` versioning ledger to 1.0.15 / Package 115 and re-compiled single-file dataset bundle via `Gaming/PY/compiler.py`.

## [2.0.0-105 / Package 114] - 2026-11-01
- Placed JavaScript Parity Engine on active hold and established Flask Parity Engine & Data Compilation Architecture in `AGENTS.md`.
- Created directory structure `Gaming/PY/` containing `config.json`, `compiler.py` (data chunker & single-file bundler), and `data/raw`, `data/lib`, `data/compiled` directories.
- Configured `config.json` with boolean flags (`use_external_raw`, `use_external_raw_lib`, `use_external_compiled`) defaulting to relative paths pointing to the React app's raw datasets (`../../public/data`) and libraries (`../../src/lib`).
- Verified `Gaming/PY/compiler.py` bundles all 20 raw BEJSON data tables into `/app/applet/Gaming/PY/data/compiled/compiled_game_bundle.105.bejson`.
- Updated `bejson_project.json` versioning ledger to 1.0.14 / Package 114.

## [2.0.0-105 / Package 113] - 2026-10-28
- Refined Obsidian Shield rendering logic for directional states across both React engine (`GameViewport.tsx`) and Vanilla JS Parity Engine mirrors (`/js/main.js` & `/public/js/main.js`).
- Facing UP & Sheathed: Shield is mounted on Shadow Link's back with the FRONT face (black body, white border, crimson crest) visible to the camera.
- Facing UP & Unsheathed: No shield drawn on back! Shield is held in left hand sticking out to the side with the solid black back texture, handle straps, and crimson central brace visible to the camera.
- Maintained crisp side-profile and front-view rendering in hand or sheathed.
- Updated `bejson_project.json` versioning ledger to 1.0.13 / Package 113.

## [2.0.0-105 / Package 112] - 2026-10-28
- Optimized Vanilla JS Parity Engine standalone runner (`/public/js/main.js`) with local library dependencies.
- Created standalone JS library mirror in `/public/js/lib/` to ensure the runner operates independently of the React source tree.
- Upgraded the Vanilla JS game loop with robust physics, Y-sorted rendering, enemy AI synchronization, and full BEJSON dataset loading.
- Fixed ES module export syntax in multiple JS mirror libraries to ensure browser compatibility.
- Added `lib_bejson_Gaming_physics_engine.js` mirror for parity with React physics logic.
- Updated `bejson_project.json` versioning ledger to 1.0.12 / Package 112.

## [2.0.0-105 / Package 111] - 2026-10-27
- Created `JsParityEngineModal.tsx` dedicated window/debugger for running and inspecting the client Vanilla JS Parity Engine (`/js/index.html` & `/js/main.js`).
- Added quick launch buttons in Start Screen (`IntroStartScreen.tsx`), Header Toolbar (`HorizToolbar.tsx`), Game HUD (`GameHUD.tsx`), and Meta-UI (`MetaUIModal.tsx`).
- Integrated live telemetry specs, reload/popout controls, and controls mapping inside the JS parity runner debugger window.
- Updated `bejson_project.json` versioning ledger to 1.0.11 / Package 111.

## [2.0.0-105 / Package 110] - 2026-10-27
- Updated `AGENTS.md` with explicit Engine and BEJSON Data Separation Mandates.
- Refactored Meta-UI Assets & About modals to present separate, unbundled downloads for Engine JS scripts (`lib_bejson_Gaming_engine.js`, Vanilla JS Parity HTML) and raw BEJSON data tables (`bejson_105_schemas_package_110.json`).
- Updated `bejson_project.json` versioning ledger to 1.0.10 / Package 110.

## [2.0.0-105 / Package 109] - 2026-10-27
- Unpacked and integrated official Core BEJSON JS libraries into `src/lib/lib_js/Core/` and `src/lib/lib_js/`.
- Enforced strict immutability mandates for all Core BEJSON libraries in `AGENTS.md` and `GEMINI.md`.
- Verified 1:1 JavaScript parity engine compatibility and download access in Meta-UI.

## [2.0.0-105 / Package 101] - 2026-10-25
- Upgraded Sword Slasher Engine JS to Integrity Era BEJSON 105 specification.
- Added 22 BEJSON 105 dataset files in `/public/data/` and `/public/config/`.
- Implemented Shadow Link dark action-RPG with top-down pixel canvas, 4-directional movement, sword slash, spin attack, dark dash.
- Created intro start screen with ominous retro Web Audio synth sound generator.
- Built cinematic opening cutscene where Shadow Link walks up to Ganon and receives Ganon's command to kidnap Princess Zelda.
- Added full levels: Ganon's Dark Sanctuary, Forgotten Cavern, Hyrule Castle Courtyard, Princess Zelda's Tower Chamber.
- Built 3-Tab Meta-UI (About/Account, Change Log, Reusable Assets Exporter).
- Added external Gemini API key toggle `[ ] Enable External Custom Keys`.

## 2026-11-30 - PKG 163: Full-spectrum audit remediation (BEJSON 105a audio/items/objects/sprites/chunks, 3-way combat parity 18/20/48/20, JS runtime table wiring, Compile.py 105a bundle, localhost server.ts, package.json alignment).
