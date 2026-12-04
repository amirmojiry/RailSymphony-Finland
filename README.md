# RailSymphony Finland

**The sound and movement of Finland.** An independent browser-based experiment that transforms live Finnish rail GPS observations into original generative music.

[Open RailSymphony (once Pages is enabled)](https://amirmojiry.github.io/RailSymphony-Finland/) · [Architecture](guides/ARCHITECTURE.md) · [Development](guides/DEVELOPMENT.md) · [Roadmap](guides/ROADMAP.md)

## Current release: 0.7 — Atlas and globe

- Live nationwide GPS observations, official train type/route/last actual delay and passenger stations, searchable/filterable map, zoom/pan/follow and optional detailed railway tracks from Väylävirasto.
- Explore Finland on a world map and a rotatable globe. Follow one train into a close view with optional official aerial imagery and local rail detail. Load nearby weather-station observations for the live or historical map time.
- Visual rings show recently scheduled music notes; official train category shapes original synth timbre and register.
- Original Nordic ambient, Rail pulse and Midnight chamber synthesis; lead, bass, harmony and counterpoint, fleet or single-train focus, user-initiated sound, volume and stereo positioning.
- Replay a single train, or import a whole Finnish calendar day of GPS observations from daily ZIP/JSON/gzip files (locally in a worker). Includes day overview, synchronized 2D/3D/audio, 60-second full-span playback, optional historical train types, and an explicitly synthetic whole-day demo.
- Export historical replays with original music and source credits in 1920×1080 landscape or 1080×1920 portrait. The browser records locally and offers a preview and download. See [video export](guides/VIDEO.md).
- Explicit synthetic demo for offline development or API outages; never substituted for live data.
- Responsive, accessible interface; no accounts, analytics, keys, dependency installation or server.

Switch between the lightweight 2D atlas and a perspective WebGL scene with ground-level GPS dots in replay, symbolic models in live mode, day/night themes, orbit/follow controls and a wide Cinema view. The country is a stylized flat model, not surveyed elevation, buildings or actual train consists. No WebGL means automatic 2D fallback. It is not a journey planner, GPS tracker for individuals, or a safety-critical service. Not all trains report GPS; an observation is not proof of an active scheduled service.

Use **World map**, then **−**, to open the globe. Select a train and use **Follow selected** for a close view. **Aerial detail** shows roofs and tree cover in the available overhead imagery. **Load weather** queries nearby FMI stations for the current time or the historical playhead. See [map controls and sources](guides/SCENE.md).

## Run locally

Requires Node.js 24+ for tests and Python 3 for the optional local static server.

```sh
python3 -m http.server 8000 --directory docs
# Open http://localhost:8000
node --test tests/*.test.mjs
```

Open via HTTP rather than file:// because browsers restrict ES module loading from file URLs. Enable sound with a click; browsers block autoplay. Music continues when switching tabs or apps where the browser permits, with a Resume sound control after interruptions. Mute to stop background updates. Use Demo to test without a working feed; open ?mode=demo for a synthetic, network-independent start or ?mode=demo&view=3d to start in 3D. Add ?view=3d to the live URL for the perspective view. 2D remains the default.

## Deploy

In [Settings → Pages](https://github.com/amirmojiry/RailSymphony-Finland/settings/pages), choose **Deploy from a branch**, **main**, **/docs**, then Save. A .nojekyll file keeps files static. All assets use relative paths. No custom Actions deployment is necessary.

## Contributing

Read [AGENTS.md](AGENTS.md), [SKILLS.md](SKILLS.md) and [development guide](guides/DEVELOPMENT.md). All changes go through a new branch, a PR, documented self-review, green CI, and squash merge. The initial empty-repository bootstrap is the only direct-main exception.

## Data and credits

Source: [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/railway-traffic/), license [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). GPS data is validated, filtered, projected and sonified. See [data contract](guides/DATA.md). Map: Natural Earth public domain; see [terms](https://www.naturalearthdata.com/about/terms-of-use/). Detailed rail network: Väylävirasto, [WMS](https://avoinapi.vaylapilvi.fi/vaylatiedot/ows), CC BY 4.0 (recolored and scaled). Original procedural audio; no samples, borrowed recordings or source code from Mini Tokyo 3D or Train Jazz. They are inspiration, not dependencies.

Source code licensing is not specified yet; public repository visibility alone does not grant an open-source license. Maintainer to choose.

## Time Machine
Open [Time Machine](https://amirmojiry.github.io/RailSymphony-Finland/?mode=timemachine) or [synthetic 3D day](https://amirmojiry.github.io/RailSymphony-Finland/?mode=timemachine&demo=1&view=3d). Download one or more GPS ZIPs from the [official archive list](https://rata.digitraffic.fi/api/v1/train-locations/dumps/list.html), select the Finnish calendar date and import. No file uploads, no automatic archive downloads. See [TIME_MACHINE.md](guides/TIME_MACHINE.md) for limits, date semantics, optional historical types, and limitations.
