# Mini Finland 3D

## Scope and data honesty
The WebGL renderer is genuinely perspective and depth tested. The country top is flat, the slab thickness and colors are artistic. Natural Earth mainland geometry and the existing projection are reused; actual elevation, terrain, buildings, train bearing, consist length, and real vehicle designs are not available. Every symbolic train is centered on its last observed GPS location, with fixed illustrative orientation and exaggerated size for visibility. Stale/expired logic matches 2D. No extrapolation. History lines split at gaps. Demo is synthetic. Day/night themes are visual palettes, not astronomical or weather observations.

## Implementation
- scene-math: bounded orbit camera (1–8x, elevation 28–85°, azimuth wrap), perspective/look-at matrices, polygon triangulation, screen-space picking, category model specifications.
- scene-geometry: triangulated mainland, stylized extruded edges, sea/grid, station or approximate city dots, sampled replay lines, box-based symbolic trains, status bases and note/selection rings.
- scene-webgl: WebGL 1 shaders, depth testing, cached per-layer GPU buffers, optional alpha-blended rail texture. Anonymous CORS image fetch for the same official WMS as 2D; on failure explain and offer 2D. No fake tracks. Bound canvas resolution to 1400 pixels per side and DPR to 1.5. No dependencies or external model assets.
- scene-map: same data and audio lifecycle as existing SVG map; switch views without restarting audio. Manual buttons, pointer orbit/pan, keyboard, selected follow and optional slow auto orbit (30fps cap); respect prefers-reduced-motion, stop rendering hidden tabs. Camera-only frames reuse cached meshes and GPU uploads; rail texture requests time out after 12 seconds. Cinema expands the map but does not record/export. Use the existing train list for keyboard selection.
- Lazy creation only when entering 3D. If WebGL fails or context is lost, return to 2D with an explicit status. Reload to retry. Background polling/audio is unchanged.

## Usage
Default 2D for low resource use; choose 3D Mini Finland or append ?view=3d. Use ?mode=demo&view=3d for offline synthetic observations (rail texture initially disabled). Drag to orbit, select Pan or hold Shift while dragging to pan. Arrows rotate/tilt, Shift+arrows pan, plus/minus zoom, Home resets. Follow selected recenters on observed GPS; manual orbit cancels follow; opt-in Auto orbit is disabled under reduced-motion. Light selects an artistic day or night palette.

## Verification
Unit tests cover matrix projection, bounds, triangulation area, category meshes, stale/expired behavior and picking. Headless Chrome (SwiftShader) exercises actual WebGL pixels, toggles, follow, camera, themes, cinema and simulated context loss. Production CORS, visual design on actual hardware, mobile performance and real audio require manual checks. No change to public hosting/CI budget. Future: true terrain/building/vector data, higher-quality models, physically accurate scale and export. Do not call these implemented until verified.
