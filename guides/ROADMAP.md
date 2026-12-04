# Product roadmap

## Milestone 0 — static MVP (merged in PR #1)
Live 2D GPS view, freshness/metrics, selection/search, original user-initiated audio, single-train historic replay, explicit synthetic demo, attribution, tests and low-cost CI. Owner activation of Pages and ruleset is tracked separately.

## Milestone 1a — layered soundscapes (version 0.2)
Original lead, bass, harmony and traffic-dependent counterpoint; three palettes; selected-train focus; bounded Web Audio graph; deterministic score tests. Browser listening/peak checks remain required.

## Milestone 1b — Rail Atlas (version 0.3)
Bounded camera, zoom/pan/follow, official generalized rail WMS and passenger stations, independent bulk timetable metadata and type filtering, category synth timbres, scheduled-note highlights and dependency-free demo browser smoke. Real Pages API/CORS/WMS, touch and listening remain manual verification tasks.

## Milestone 2 — Mini Finland
Evaluate Vue 3/TypeScript + MapLibre GL + Three.js or a minimal WebGL layer. Verify public map provider license/limits before integrating. Add vector rail geometry, richer station detail, genuine 3D camera-follow, terrain/buildings at suitable zoom, day/night, weather only if licensed, graceful low-power 2D fallback. No copying third-party project assets without review.

## Milestone 3 — national replay and music
Use verified historical ZIP data with local preprocessing, compressed chunks and optional static fixtures; do not download all archives from browser by default. Deterministic timeline, multiple trains, original ambient/pulse/chamber soundscapes, train categories from official metadata. Explore offline audio rendering and synchronized 24h replay.

## Milestone 4 — Cinema and YouTube
Local-only export (vertical 1080x1920, landscape 1920x1080), 30 fps target, subtitles, source credit, original soundtrack, deterministic replay, no expensive CI rendering. See VIDEO.md for the separate IC 42 connectivity short.

## Acceptance
Every milestone needs tests, accessible UI, explicit real/demo status, actual browser checks, a self-reviewed green PR, documentation and budget review. No claims of deployment or feature completion without verification.
