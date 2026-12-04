# Architecture

## Static-first decision
Version 0.5 uses native ES modules, SVG, WebGL and Web Audio. It requires no npm install, bundler, server or CDN. The optional official rail network uses the same external WMS image in each renderer. This is a deliberate MVP trade-off: 2D and a lightweight original 3D renderer, with no framework or map SDK. GitHub Pages hosts docs/ from main. Developer guides live outside the published folder.

## Modules
- core.mjs: pure data validation, stable identity, freshness, history, projection, metrics, note mapping.
- atlas.mjs: pure bounded 2D camera and WMS/projection alignment; independent of the SVG renderer.
- metadata.mjs: validated train/station metadata, exact identity joins and last actual delay.
- geography.mjs: shared Natural Earth outline and approximate city label coordinates.
- map.mjs: SVG layers, zoom/pan/follow, official passenger station dots, optional WMS, keyboard and pointer interaction.
- scene-math.mjs / scene-geometry.mjs: pure perspective matrices, triangulation, picking and symbolic meshes.
- scene-webgl.mjs: GPU buffers, depth-tested perspective rendering, optional official WMS texture.
- scene-map.mjs: view adapter, camera controls, 2D fallback, opt-in orbit/cinema. See SCENE.md.
- soundscape.mjs: deterministic pure score planner, layered notes and palettes.
- audio.mjs: original synthesizer, compressor and bounded scheduler; no external samples.
- time-machine.mjs: local-day boundaries, bounded downsampling, indexed multi-train snapshots and deterministic synthetic day.
- archive-import.mjs / archive-worker.mjs: streaming local archive extraction, validation, worker progress and cancellation; no upload.
- app.mjs: state, polling, view controls, shared replay clock and optional historical metadata; aborts in-flight requests on mode change.
- index.html/styles.css: responsive interface, semantic controls, attribution and notices.

Flow: REST fetch → validate → deduplicate → classify by observation time → metrics/map/list → user-enabled audio. Replay uses historical observations as a separate time domain; Demo uses synthetic data. Map country outline is Natural Earth 1:110m, reduced resolution; city labels are approximate. A sampled route is not an authoritative track line.

## Operational constraints
Poll only in live mode when visible or explicitly listening in the background; 20-second interval and exponential backoff; no polling from CI. Missing data stays missing. Background polling only for user-enabled live audio; no persistent collection; no accounts, geo permission, telemetry, secrets or user logs. Use a single static HTML route to avoid Pages routing issues.

## Future
Add verified vector rail geometry, real elevation/building datasets if licensing and performance permit, deterministic cinema export and optional local archive preprocessed chunks. Current 3D geometry is stylized, not elevation data. Introduce build tooling only with pinned dependencies, lockfile, bundle budget and verified Pages base path. See ROADMAP.md.
