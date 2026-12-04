# Repository skill map

This is a repository guide for coding agents, not an installed ChatGPT skill. Choose the smallest relevant scope and read its linked instructions before editing.

| Task | Read | Primary files | Verify |
|---|---|---|---|
| Live GPS / errors / rate limits | guides/DATA.md | docs/js/core.mjs, docs/js/app.mjs | invalid rows, stale age, retry/backoff, hidden tab |
| Projection / markers / UI | guides/ARCHITECTURE.md, guides/SCENE.md | docs/js/atlas.mjs, docs/js/earth.mjs, docs/js/map.mjs, docs/index.html, docs/styles.css | globe visibility, local registration, mobile, keyboard, reduced motion |
| Weather observations | guides/DATA.md | docs/js/weather.mjs, docs/js/app.mjs | closest station, replay-time cutoff, missing/weather failure states |
| 3D scene / cinema | guides/SCENE.md | docs/js/scene-math.mjs, docs/js/scene-geometry.mjs, docs/js/scene-webgl.mjs, docs/js/scene-map.mjs | projection, mesh, picking, context loss, reduced motion, fallback |
| Train and station metadata | guides/DATA.md | docs/js/metadata.mjs, docs/js/app.mjs | exact identity, stale metadata, last actual delay, rate limits |
| Sonification | guides/AUDIO.md | docs/js/soundscape.mjs, docs/js/audio.mjs, docs/js/core.mjs | deterministic mappings, user gesture, mute, background listening, interruption/resume, silence, bounded voices |
| Whole-day import / replay | guides/TIME_MACHINE.md, guides/DATA.md, guides/AUDIO.md | docs/js/time-machine.mjs, docs/js/archive-import.mjs, docs/js/archive-worker.mjs, docs/js/app.mjs | ZIP bounds/checksum, no upload, DST, no future samples, gaps, cancellation |
| Historical replay | guides/DATA.md | docs/js/core.mjs, docs/js/app.mjs, docs/js/map.mjs | date/time zone, sorted samples, gaps, controls |
| CI / Pages / PR | AGENTS.md, guides/DEVELOPMENT.md | .github/, docs/.nojekyll | checks pass, relative paths, no extra charges |
| Replay video / connection analysis | guides/VIDEO.md | docs/js/replay-video*.mjs, tests/replay-video.test.mjs | local-only recording, both orientations, timestamp alignment, sound, provenance, privacy |

## Procedure
Inspect only related files, reproduce with a fixture or demo, implement pure logic first, add tests, then UI. Review actual PR diff and document manual verification. Do not repeat expensive CI runs for cosmetic changes; do run CI on the final head. Open a new branch and PR every time. Never use live API data in unit tests. Do not install tools or send private data to third parties without authorization.
