# Original data sonification

Audio is generated locally by Web Audio oscillators, with no external samples or existing compositions. The pure score planner (docs/js/soundscape.mjs) returns events independently of the browser engine. This provides a foundation for deterministic offline rendering.

## Mapping
- Latitude quantizes to the active pitch palette; longitude determines stereo position (bass is less widely panned).
- Speed shortens melody envelopes. Fresh moving train count and mean speed influence tempo, bounded to 44–124 BPM.
- Stable ordering by train number and identity selects the lead. Every fourth beat adds a low-register bass and a quiet harmony from a second observation when possible. A fleet with four or more trains adds occasional counterpoint. All layers are based on actual observations, or explicitly synthetic Demo.
- Nordic ambient: soft sine melody and longer harmony; Rail pulse: lower, short triangle pulses; Midnight chamber: slower minor pentatonic palette and sustained harmony. All are original procedural mappings.
- Listen to the fleet or select a single train. Selected scope without a fresh moving selection is silent; no fallback to another train.
- The UI labels train numbers and roles of notes actually scheduled; the decorative bars are not a measured waveform.

## Safety and lifecycle
Only fresh moving samples produce events. No events when live feed is failed/paused, replay paused, or missing/stale data. Starting sound requires a user gesture. Mute, hidden tabs, mode changes, and page exit stop audio. Scope or palette changes reset the phrase and stop sustained notes. Feed failure resets and silences active notes. At most four score events per beat and 24 simultaneous oscillators; per-note gain is bounded, master gain limited and a compressor reduces peaks. Verify actual loudness and quality by listening before release; unit tests do not establish acoustic loudness.

## Tests and future
Pure tests cover deterministic score ordering, density, layers, scope, missing/stale observations, style differences, envelope and voice bounds. Manual browser tests must cover audio gesture, volume, mute, style/scope changes, hidden tab, failure, replay, mobile speakers and headphones. Future: official category metadata for instrumentation, richer chord design, deterministic offline audio exports and loudness/peak checks. Preserve data attribution in exported videos and distinguish generated audio from real sounds.
