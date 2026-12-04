# Atlas, globe and Mini Finland 3D

## World and local controls
The atlas opens over Finland. Choose **World map** for the full equirectangular view, then **−** for the orthographic globe. Drag the globe or use the arrow keys to rotate it. **+** brings the atlas back around the chosen globe orientation. If you zoom out from the widest 3D scene, the globe opens in the atlas. Home or Reset restores the national view in the relevant renderer.

Select a GPS marker or train in the list and choose **Follow selected** to center the close view. The atlas supports up to 1024× relative to its national view and the perspective camera up to 384×. Use plus/minus, Ctrl+scroll, or the map buttons to adjust. Local imagery starts at 32× when **Aerial detail** is enabled. Photos from the National Land Survey of Finland show real roofs, terrain and vegetation as seen from above. In 3D they are a texture on the map surface. Individual buildings, trees and terrain elevations are not modeled.

To see weather, select a train or position the map over Finland and choose **Load weather**. The card reports the closest eligible station observation within 65 km, with observation time and distance. Historical queries end at the replay clock and show station data available at or before that time. The card represents a snapshot. Click again after seeking. From the world view outside Finland, the weather lookup uses Helsinki. Synthetic demo does not request station weather.

## Scope and data honesty
The WebGL renderer is perspective and depth tested. The country top is flat, and the slab thickness and colors are artistic. Live and standalone demo trains use centered symbolic models with fixed illustrative orientation and exaggerated size for visibility. Historical views use screen-sized dots centered on the last sampled GPS location, on the same display plane as the rail texture. The 3D camera, selection and audio highlights work with those dots. Stale and expired logic matches 2D. Single-train history lines connect samples and split at gaps. Day/night themes are visual palettes.

## Implementation
- scene-math: bounded orbit camera (1–384×, elevation 28–85°, azimuth wrap), perspective/look-at matrices, polygon triangulation, screen-space picking, category model specifications.
- scene-geometry: triangulated mainland, stylized extruded edges, sea/grid, station or approximate city dots, sampled replay lines, box-based symbolic trains, status bases and note/selection rings.
- scene-webgl: WebGL 1 shaders, depth testing, cached GPU buffers, and optional registered aerial and rail textures. Anonymous CORS image requests for the same sources as 2D. At close zoom a GPS pin replaces the symbolic model for precision. Bound canvas resolution to 1400 pixels per side and DPR to 1.5. No dependencies or external model assets.
- scene-map: same data and audio lifecycle as existing SVG map; switch views without restarting audio. Manual buttons, pointer orbit/pan, keyboard, selected follow and optional slow auto orbit (30fps cap); respect prefers-reduced-motion, stop rendering hidden tabs. Camera-only frames reuse cached meshes and GPU uploads; rail texture requests time out after 12 seconds. Cinema expands the map but does not record/export. Use the existing train list for keyboard selection.
- Lazy creation only when entering 3D. If WebGL fails or context is lost, return to 2D with an explicit status. Reload to retry. Background polling/audio is unchanged.

## Usage
Default 2D for low resource use; choose 3D Mini Finland or append ?view=3d. Use ?mode=demo&view=3d for offline synthetic observations (rail and aerial textures initially disabled). Drag to orbit, select Pan or hold Shift while dragging to pan. Arrows rotate/tilt, Shift+arrows pan, plus/minus zoom, Home resets. Follow selected recenters on observed GPS; manual orbit cancels follow; opt-in Auto orbit is disabled under reduced-motion. Light selects an artistic day or night palette.

## Verification
Unit tests cover the globe's visible hemisphere, local image registration, historic weather bounds, camera projections, category meshes and picking. Headless Chrome (SwiftShader) exercises WebGL pixels, globe rotation, deep zoom, follow, camera, themes, cinema and simulated context loss. The browser test uses a timestamped weather fixture. The existing video export renders its own national 2D composition with the bundled rail snapshot.
