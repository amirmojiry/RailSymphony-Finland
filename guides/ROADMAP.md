# Product roadmap

## Milestone 0 — static MVP (merged in PR #1)
Live 2D GPS view, freshness/metrics, selection/search, original user-initiated audio, single-train historic replay, explicit synthetic demo, attribution, tests and low-cost CI. Owner activation of Pages and ruleset is tracked separately.

## Milestone 1a — layered soundscapes (version 0.2)
Original lead, bass, harmony and traffic-dependent counterpoint; three palettes; selected-train focus; bounded Web Audio graph; deterministic score tests. Browser listening/peak checks remain required.

## Milestone 1b — Rail Atlas (version 0.3)
Bounded camera, zoom/pan/follow, official generalized rail WMS and passenger stations, independent bulk timetable metadata and type filtering, category synth timbres, scheduled-note highlights and dependency-free demo browser smoke. Real Pages API/CORS/WMS, touch and listening remain manual verification tasks.

## Milestone 2 — Mini Finland 3D (version 0.4)
Native perspective WebGL with shared flat geography, symbolic category models, orbit/tilt/zoom/follow, day/night palettes, optional official WMS texture, selection and Cinema layout, 2D fallback and deterministic browser tests. Actual elevation, buildings, model consists, vector rail geometry and weather remain future enhancements, subject to verified data and licensing. No third-party model assets.

## Milestone 3 — Time Machine (version 0.5)
Local streaming ZIP/JSON/gzip import with worker, bounded time-bucket preprocessing, Finnish calendar day with DST, indexed multi-train snapshots, explicit synthetic day, shared 2D/3D/audio clock, hourly coverage and full-span/60-second playback. Optional official historical types by exact identity. No bulk archives committed or automatic archive downloads. Verify real archive sizes/contents and operational historical metadata separately; compact chunk persistence and offline audio rendering/export remain future work.

Version 0.5.1 uses the agency's detailed WMS, a shared extent for 2D and 3D, ground-level GPS dots in 3D replay, and reported accuracy in observation details. The February 17 archive and a regional comparison against the official track geometries are documented in [DATA.md](DATA.md#february-17-2026-alignment-check). Local vector detail remains a future enhancement.

## Milestone 4 — Replay video (version 0.6)
Local landscape and portrait Full HD recordings, 30 fps target, Finnish replay clock, source credits, and an original soundtrack locked to the recording clock. Short mock recordings verify both encoders and decoded audio in existing CI. Caption tracks, 3D camera export and a faster-than-real-time renderer remain future work. See [VIDEO.md](VIDEO.md) for export and the separate IC 42 connectivity short.

## Milestone 5 — Atlas and globe (version 0.7)
World context with a rotatable globe, train-centered neighborhood zoom, optional Finnish orthophotos and close rail imagery, and explicit station-weather lookup in live and historical modes. True elevation and volumetric building and vegetation geometry remain future work.

## Acceptance
Every milestone needs tests, accessible UI, explicit real/demo status, actual browser checks, a self-reviewed green PR, documentation and budget review. No claims of deployment or feature completion without verification.
