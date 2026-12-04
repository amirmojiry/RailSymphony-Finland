// Explicitly enabled audio is allowed to continue when the browser hides the page.
// Actual page exit, mute and mode changes are handled separately by the caller.
export const shouldPollLive = (mode, hidden, soundEnabled) =>
  mode === 'live' && (!hidden || soundEnabled);
export const shouldPauseReplay = (hidden, soundEnabled) =>
  hidden && !soundEnabled;
