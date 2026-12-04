# Original data sonification

Audio is generated locally by Web Audio oscillators. This is an original mapping, not a reconstruction of Train Jazz or any existing composition.

- Latitude quantizes to an original pentatonic pitch palette.
- Longitude maps to bounded stereo pan; fallback mono when unsupported.
- Speed influences envelope and the fleet mean moving speed plus train count determines tempo (52–112 BPM).
- Nordic ambient uses sine; Rail pulse uses a lower-register triangle and shorter notes.
- Notes are selected in stable train-number order from fresh moving observations; one note per beat, maximum 12 simultaneous voices.
- Use only observed positions. No notes from expired, stale or stationary trains. Live fetch failure silences new notes. In replay, audio follows the simulated time and only plays while playback runs.
- Start only on user gesture; master gain and volume cap; mute immediately ramps gain down and stops active voices. Hidden tabs and page exit stop audio.
- Audio is a creative encoding, not an acoustic recording or safety signal. Demo is synthetic.

Future: train-category instrumentation after verified metadata; chord design, independent rhythmic layers, deterministic offline audio exports and loudness/peak checks. Keep sound effects and samples original or properly licensed. For exported compositions, include data attribution and distinguish artistic mapping from real sounds.
