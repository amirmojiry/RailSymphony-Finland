# Video workflow (separate from public site)

## First short: internet on IC 42
Collect SignalMetrix CSV locally. Do not put original exports into git, CI logs, public Pages or third-party analytics. Logs may contain device/network identifiers, personal location or precise travel times. Redact and aggregate before publishing.

1. Preserve private original and record the measurement method, timezone, network type, train number and Finnish departure date.
2. Fetch official GPS history for the selected train/date. Parse timestamps to UTC and align each probe to nearby GPS samples. Interpolate only within a documented small bounded interval, or label nearest observation and time delta. Never infer position across long gaps.
3. Treat probe failure/ICMP timeout as failed probe, not proof of complete Internet outage. Separate missing measurement intervals from failures. Avoid comparing different networks/trips as a controlled experiment unless measured simultaneously.
4. Aggregate for the public video: approximate route segments, observed failure rate, successful ping statistics, gap durations, honest sample counts. Remove cell/device IDs and unrelated coordinates. Avoid publishing private exact travel timeline unless owner explicitly chooses.
5. Create 9:16 map animation (60s target) with clearly distinct colors for successful/slow/failed/missing, explanatory captions and Fintraffic / digitraffic.fi CC BY 4.0 attribution. Include source link and modification note in description. Use original audio if desired.
6. Review visual labels, units, timezone, sample alignment, privacy and audio levels before publishing.

## Future Cinema
Local video render using a deterministic timeline, original audio and FFmpeg or equivalent. Keep rendering and private data processing out of GitHub Actions. Export sanitized public aggregates only after review. Target a reusable 9:16 and 16:9 workflow. No automatic YouTube upload.
