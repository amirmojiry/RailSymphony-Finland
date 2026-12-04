# Replay video and publishing

## Export from RailSymphony
1. Load a single historical journey in **Replay**, or import a day in **Time Machine**. The synthetic Time Machine day also works and carries a fictional-data label.
2. Set **Soundscape** and **Listen to**. If music is scoped to one train, select it before exporting. The exporter uses those settings at a fixed mix level. Music follows fresh, moving observations and is silent in data gaps.
3. Open **Export video for YouTube**. Choose landscape (1920×1080, 16:9) or portrait (1080×1920, 9:16) and 15, 30 or 60 seconds. Use **Full replay** or move the playhead and choose **Playhead to end** to shorten the historical span. The video clock shows Finnish local time, including the UTC offset.
4. Choose **Create video** and keep the tab visible. The 2D export uses the national framing, sampled GPS dots, a time bar and source credits. Its optional rail layer is a bundled snapshot downloaded from the official detailed Väylävirasto WMS on 4 December 2026. Replay markers retain their observed coordinates. The in-app interactive 3D camera and controls are for viewing.
5. Preview and download the result, then upload it yourself in YouTube Studio. The browser aims for 30 fps and writes WebM (VP8/Opus) where supported, with MP4 (H.264/AAC where the browser provides it) as a fallback. Both containers are listed in [YouTube's supported formats](https://support.google.com/youtube/troubleshooter/2888402).

Recording takes roughly the selected duration. Frame rate can fall on slower devices, and locking the screen or hiding the tab cancels an active export. Current desktop Chrome/Edge is the recommended starting point. The app uses the browser's canvas, audio synthesizer and encoder without a microphone, screen capture, server-side render, external asset fetch during export, or upload. Imports, temporary render data and video stay local. The encoded file remains available on the current page until a different replay is loaded or the page is left.

Credits appear in the video. For a public video description, credit [Fintraffic / Digitraffic](https://www.digitraffic.fi/en/railway-traffic/) for sampled and projected GPS, [Väylävirasto](https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?service=WMS&version=1.3.0&request=GetCapabilities) for the recolored and scaled rail snapshot when shown, and [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) for the outline. GPS and rail sources are licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The soundtrack is original RailSymphony sonification.

## Separate workflow for internet measurements on IC 42
Collect SignalMetrix CSV locally. Do not put original exports into git, CI logs, public Pages or third-party analytics. Logs may contain device/network identifiers, personal location or precise travel times. Redact and aggregate before publishing.

1. Preserve private original and record the measurement method, timezone, network type, train number and Finnish departure date.
2. Fetch official GPS history for the selected train/date. Parse timestamps to UTC and align each probe to nearby GPS samples. Interpolate only within a documented small bounded interval, or label nearest observation and time delta. Never infer position across long gaps.
3. Treat probe failure/ICMP timeout as failed probe, not proof of complete Internet outage. Separate missing measurement intervals from failures. Avoid comparing different networks/trips as a controlled experiment unless measured simultaneously.
4. Aggregate for the public video: approximate route segments, observed failure rate, successful ping statistics, gap durations, honest sample counts. Remove cell/device IDs and unrelated coordinates. Avoid publishing private exact travel timeline unless owner explicitly chooses.
5. Create 9:16 map animation (60s target) with clearly distinct colors for successful/slow/failed/missing, explanatory captions and Fintraffic / digitraffic.fi CC BY 4.0 attribution. Include source link and modification note in description. Use original audio if desired.
6. Review visual labels, units, timezone, sample alignment, privacy and audio levels before publishing.
