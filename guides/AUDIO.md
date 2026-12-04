# Original data sonification

Audio is generated locally by Web Audio oscillators, with no external samples or existing compositions. The pure score planner (docs/js/soundscape.mjs) returns events independently of the browser engine. This provides a foundation for deterministic offline rendering.

## Mapping
- Latitude quantizes to the active pitch palette; longitude determines stereo position (bass is less widely panned).
- Speed shortens melody envelopes. Fresh moving train count and mean speed influence tempo, bounded to 44–124 BPM.
- Stable ordering by train number and identity selects the lead. Every fourth beat adds a low-register bass and a quiet harmony from a second observation when possible. A fleet with four or more trains adds occasional counterpoint. All layers are based on actual observations, or explicitly synthetic Demo.
- Nordic ambient: soft sine melody and longer harmony; Rail pulse: lower, short triangle pulses; Midnight chamber: slower minor pentatonic palette and sustained harmony. All are original procedural mappings.
- Verified live metadata categories alter melodic synth waveform, register or envelope: InterCity soft keys, Pendolino high strings, freight low cello-like, commuter short pluck, other long-distance bell tone. These are oscillator timbres, not recordings or realistic sampled instruments. Unknown, stale, demo or replay metadata uses the base palette.
- Listen to the fleet or select a single train. Selected scope without a fresh moving selection is silent; no fallback to another train.
- The UI labels train numbers and roles of notes most recently scheduled; the decorative bars are not a measured waveform.

## Safety and lifecycle
Only fresh moving samples produce events. No events when live feed is failed/paused, replay paused, or missing/stale data. Starting sound requires a user gesture. Mute, mode changes, replay pause/end and page exit stop audio. Hiding a tab alone does not stop explicitly enabled sound. Live data polling continues while sound is enabled; map/list rendering pauses. A short 1.6-second audio-clock queue smooths normal timer throttling; stale/failed observations do not produce new notes. Demo is generated at score time and historical replay uses the simulated time. The AudioContext state is monitored; on return to a visible tab the app tries to resume, and offers a Resume sound button if interrupted. Browsers/OS may suspend or discard pages, especially mobile or screen lock; background playback is best effort, not guaranteed. No fake keepalive audio. Scope or palette changes reset the phrase and stop sustained notes. Feed failure resets and silences active notes. At most four score events per beat and 24 simultaneous oscillators; per-note gain is bounded, master gain limited and a compressor reduces peaks. Verify actual loudness and quality by listening before release; unit tests do not establish acoustic loudness.

## Tests and future
Pure tests cover deterministic score ordering, density, layers, scope, missing/stale observations, style differences, envelope and voice bounds. Manual browser tests must cover audio gesture, volume, mute, style/scope changes, hidden tab playback, switching apps, return/resume after device interruption, mute while visible, failure, replay, mobile speakers and headphones. Future: richer original instrument synthesis, chord design, deterministic offline audio exports and loudness/peak checks. Preserve data attribution in exported videos and distinguish generated audio from real sounds.

The map highlights the train IDs of the most recently scheduled batch, not a measurement of current audio amplitude. Type filtering affects the visible map/list but does not change the selected train detail or musical scope. Scope determines audio eligibility.

## Time Machine
The same pure score planner receives all recent observations at the shared virtual clock, with no future sample relative to the evaluated time. At accelerated playback the scheduler looks ahead on the virtual clock and note highlights mean scheduled notes, not exact acoustic amplitude or simultaneous observation. Changing speed/seek resets queued notes; missing/paused/expired data remains silent. Optional historical official type metadata influences timbre only on exact identity matches. Imported metadata is retrospective; synthetic days use the base palette. Deterministic offline audio rendering/export is future work.
