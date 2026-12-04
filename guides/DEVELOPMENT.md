# Development and release workflow

## Local
Node 20+; no npm install. From repository root:
```sh
node --test tests/*.test.mjs
for file in docs/js/*.mjs tests/*.mjs; do node --check "$file"; done
python3 -m http.server 8000 --directory docs
```
Open localhost:8000. Demo is available without live data. Never make live network requests in unit tests.

## Manual smoke test
1. Open at desktop and mobile widths; tab through controls, select a train by keyboard and click a marker.
2. Live: verify actual GPS request, timestamp, moving/old states, search/type filter, official timetable names, route, last actual delay, attribution and optional official WMS. Zoom/pan/follow/reset with keyboard, buttons, pointer and touch; confirm missing metadata/layer does not block GPS. Verify Digitraffic CORS for Pages origin in developer tools; no credentials or user identifiers.
3. Block the network: clear error and aging of retained observations; no fabricated live positions. Restore and verify retry.
4. Demo: visible synthetic label; enable, mute, adjust volume and change among all three soundscapes; compare fleet and selected-train scope (silence if no fresh selection), confirm displayed note train IDs and roles, listen for clipping and switch tabs and applications to confirm audio continues where supported; return and mute; test interruption/resume, hidden tabs with sound off (polling pauses), and page exit.
5. Replay: load a train/date with known GPS, try nonexistent data, seek, play/pause, change speed, inspect gap behavior.
6. Verify reduced motion, text contrast, mobile overflow, missing API and audio unsupported. Report any untested item.

## Branch policy
Only initial bootstrap may create main directly. Every change starts from current main on a new branch, PR, complete diff self-review and green CI. Use concise imperative commits; squash merge the reviewed head after resolving findings. No direct main pushes or bypass. GitHub prohibits approving your own PR as an independent reviewer; use a documented COMMENT self-review. Required independent review only if another maintainer is available.

## Owner setup (GitHub)
- Settings → Pages → Build and deployment → Deploy from a branch → main /docs → Save.
- Settings → Rules → Rulesets → New branch ruleset → target default branch; require pull requests (0 required independent approvals for solo-maintainer workflow), require status checks (CI / check; choose the exact displayed check after it runs), block force pushes and deletion. Apply rules to main with no routine bypass. Verify rule activation. Alternatively use branch protection for main.
- Settings → General → Pull Requests: enable squash merging and automatic deletion of head branches; disable other merge methods if preferred.
- Actions: standard GitHub-hosted Linux only, no scheduled jobs. Review billing budget and disable paid usage at account level as appropriate. CI is one job, 3-minute timeout, cancels superseded PR runs; no npm dependencies, cache, artifact or browser download. Public repository standard runners and Pages are free under current GitHub policy; account-wide paid runner/storage usage is separate.
- Deploy from branch rather than adding a second custom deployment workflow. Check built-in Pages deployment and open the public URL.

Administrative settings may need the owner UI; documentation does not constitute enforcement. Never state settings are active without checking.

## Dependency-free browser smoke
CI runs a small HTML harness against the static site in installed headless Chrome using Demo (no external API). It checks map selection, zoom, follow, manual pan, keyboard reset, type filtering and replay controls without external calls. No extra job, npm install or browser download; real GPS/WMS/CORS, touch, sound quality and background listening remain manual checks.

For 0.4, run Demo and switch 2D/3D, select/follow a train, orbit/tilt/zoom, change day/night, switch Cinema, simulate context loss and verify 2D fallback. Verify GPU output and actual 3D WMS CORS on Pages separately. Check reduced-motion and mobile touch manually. The existing CI job uses Chrome's SwiftShader software WebGL to run the deterministic browser smoke; no browser downloads.

Chrome smoke uses a local, ephemeral Chrome profile and the DevTools protocol through Node's built-in WebSocket. Poll for actual SMOKE_PASS/SMOKE_FAIL with a 45-second wall-clock deadline, rather than virtual time which can finish before a worker replies. The shell ceiling is 65 seconds and the job still has a three-minute upper bound; no dependency install, extra runner or scheduled job. Node 24 is recommended for the browser runner.

Time Machine tests use generated JSON/ZIP/gzip fixtures (no live requests). Browser smoke includes whole-day synthetic seek/play/pause and a local archive import through the module worker. Manually import a real official archive and adjacent day, check DST, progress/cancel, memory and metadata on desktop/mobile. Do not claim real archive coverage from fixture tests.
