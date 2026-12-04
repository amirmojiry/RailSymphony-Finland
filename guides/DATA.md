# Data contract and limits

Official documentation: https://www.digitraffic.fi/en/railway-traffic/ and detailed Finnish https://www.digitraffic.fi/rautatieliikenne/ ; Swagger https://rata.digitraffic.fi/swagger/ ; status https://status.digitraffic.fi/ .

- GET https://rata.digitraffic.fi/api/v1/train-locations/latest: latest GPS for trains with observations in the last 15 minutes. A train may report GPS without being in service.
- GET /api/v1/train-locations/{departureDate}/{trainNumber}: historic samples; date is first departure date in Finnish local time, not UTC date. Number is integer 1–99999. Browser times are converted for display to Europe/Helsinki.
- Expected array rows contain departureDate, trainNumber, timestamp (UTC ISO 8601), speed (km/h), location.coordinates ([longitude, latitude]). Reject malformed values; identity = date/number. Keep latest by timestamp per identity. No train-type inference from number.
- Fresh ≤120 seconds; moving ≥5 km/h; old >120 seconds; expired >15 minutes or more than 30 seconds in the future. Display old samples distinctly, exclude old samples from movement metrics and audio. Empty valid array is not an error. On fetch failure, retain last samples with visible error state and silence live audio; expire by age.
- Historical playback selects the last observed sample at or before cursor; stale and expired classifications apply relative to simulated time. Route breaks at gaps >120 seconds. No interpolated GPS claims.
- Poll every 20 seconds, one in-flight request, 10s live timeout, 15s history timeout. Backoff on failures; honor readable Retry-After. Pause hidden tabs; no scheduled server fetches. Browser sends gzip automatically. Identify app as Digitraffic-User: RailSymphony-Finland/0.1 without PII. Custom header triggers CORS preflight; verify real Pages origin in browser. If CORS is blocked, do not add a free random proxy; use Demo and investigate upstream.
- General unauthenticated limit is 60/min/IP; this app normally uses 3/min per visible tab. Many tabs/shared IPs can still hit limits; do not hammer endpoints. For higher-frequency production, investigate supported MQTT and throttling before adoption.
- Some trains have no GPS; data is not safety-critical or guaranteed current. Do not claim a complete national census.
- Source: Fintraffic / digitraffic.fi, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Changes: validated, filtered, projected and sonified data. Terms https://www.digitraffic.fi/en/terms-of-service/ . Coding guidance https://www.digitraffic.fi/en/support/instructions/ . Preserve attribution on site and exported videos.
- Country boundary: Natural Earth, ne_110m_admin_0_countries.geojson (FIN feature), source https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson ; public domain https://www.naturalearthdata.com/about/terms-of-use/ . Simplified geometry, not for navigation.

Future: archives are available as daily ZIPs; evaluate size, licensing, data completeness and local storage. Do not commit raw personal location or mobile measurement CSVs.
