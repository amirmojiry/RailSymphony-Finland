# Architecture

## Static-first decision
Version 0.3 uses native ES modules, SVG and Web Audio. It requires no npm install, bundler, server or CDN. The optional official rail network uses a single external WMS image. This is a deliberate MVP trade-off: simple 2D map today, easy migration to Vue 3/TypeScript and MapLibre/Three.js if the complexity warrants it. GitHub Pages hosts docs/ from main. Developer guides live outside the published folder.

## Modules
- core.mjs: pure data validation, stable identity, freshness, history, projection, metrics, note mapping.
- atlas.mjs: pure bounded 2D camera and WMS/projection alignment; independent of the SVG renderer.
- metadata.mjs: validated train/station metadata, exact identity joins and last actual delay.
- map.mjs: SVG layers, zoom/pan/follow, official passenger station dots, optional WMS, keyboard and pointer interaction.
- soundscape.mjs: deterministic pure score planner, layered notes and palettes.
- audio.mjs: original synthesizer, compressor and bounded scheduler; no external samples.
- app.mjs: state, polling, view controls, replay lifecycle; aborts in-flight requests on mode change.
- index.html/styles.css: responsive interface, semantic controls, attribution and notices.

Flow: REST fetch → validate → deduplicate → classify by observation time → metrics/map/list → user-enabled audio. Replay uses historical observations as a separate time domain; Demo uses synthetic data. Map country outline is Natural Earth 1:110m, reduced resolution; city labels are approximate. A sampled route is not an authoritative track line.

## Operational constraints
Poll only in live mode when visible or explicitly listening in the background; 20-second interval and exponential backoff; no polling from CI. Missing data stays missing. Background polling only for user-enabled live audio; no persistent collection; no accounts, geo permission, telemetry, secrets or user logs. Use a single static HTML route to avoid Pages routing issues.

## Future
Add vector rail geometry and a genuine 3D renderer using the camera boundary, multi-train historic replay and cinema. Do not equate the current 2D camera with actual 3D. Introduce build tooling only with pinned dependencies, lockfile, bundle budget and verified Pages base path. See ROADMAP.md.
