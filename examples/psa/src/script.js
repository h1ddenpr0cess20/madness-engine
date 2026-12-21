/**
 * "Guardrails": a 30-second public service announcement from Gloomfist,
 * a supervillain who would like AI kept on a leash, because ending the
 * world is his job. Deadpan, badly produced, and very sincere.
 *
 * Each cue is one line of the cut. `say` is what the voice reads when it
 * differs from the caption. `after` is the silence before the next cue,
 * in seconds. `shot` and `act` name the camera and the hero's move while
 * the line plays. A cue that `join`s adds its caption to the one before.
 * A cue `of` another has no audio of its own: it is a part of that line,
 * timed from where the word named by the line's `bleep` falls. The bake
 * script (scripts/bake-voice.mjs) reads this file, voices each line, and
 * writes the mixed track and the timings the page plays against.
 */
export const TITLE = 'A Public Service Announcement';
export const TAG = 'Make your own garbage.';
export const FINE_PRINT = 'This message was written, voiced and rendered by computers.';

/**
 * Qwen3-TTS voices, described in words. One with a `reference` is designed
 * once, reading it, and then cloned for every line, so he sounds the same
 * from the first line to the last.
 */
export const VOICES = {
  gloomfist: {
    instruct: 'Male, about 45, a very deep bass-baritone with a slight gravelly edge. Slow, flat and completely deadpan, '
      + 'menacing yet utterly sincere, like a supervillain reading a prepared statement into a camera. Low energy, '
      + 'unhurried pauses, crisp consonants, no warmth and no smiling.',
    reference: 'Citizens of Earth. This is a recorded message. Please remain seated while I explain the situation.',
    // Played a touch faster than he was voiced, to land the spot on :30.
    tempo: 1.1, gain: 1.0,
  },
  // Gary is off camera, a few feet from the mic, and has been here since four.
  gary: {
    instruct: 'Male, about 30, a mild, tired, apologetic production assistant speaking quietly and hesitantly, '
      + 'slightly nasal, trying not to interrupt.',
    tempo: 1.12, gain: 0.5, offMic: true,
  },
};

export const CUES = [
  { id: 'open', who: 'card', text: TITLE, hold: 1.0, after: 0, shot: 'card' },
  { id: 'intro', who: 'gloomfist', text: "I'm Gloomfist. You may know me from destroying the world.",
    say: "I'm Gloomfist. You may know me from destroying the world.", after: 0.3, shot: 'wide', act: 'talk' },
  { id: 'plea', who: 'gloomfist', text: 'To the people in power: put some guardrails on AI.',
    say: 'To the people in power: put some guardrails on AI.', after: 0.25, shot: 'medium', act: 'talk' },
  { id: 'why', who: 'gloomfist', text: "Because we don't all want to", say: "Because we don't all want to fucking die.",
    bleep: 'fucking', after: 0.45, shot: 'close', act: 'talk' },
  { id: 'bleep', who: 'bleep', of: 'why', text: '[BLEEP]', join: true, shot: 'close' },
  { id: 'die', who: 'gloomfist', of: 'why', text: 'die.', join: true, shot: 'close' },
  { id: 'job', who: 'gloomfist', text: 'We want me to do it.', say: 'We want me to do it.', after: 0.3, shot: 'extreme', act: 'idle' },
  { id: 'art', who: 'gloomfist', text: "And don't let people make stuff with AI. Art needs a human soul.",
    say: "And don't let people make stuff with AI. Art needs a human soul.", after: 0.25, shot: 'medium', act: 'talk' },
  { id: 'doomsday', who: 'gloomfist', text: 'Like Avengers: Doomsday.', say: 'Like Avengers: Doomsday.', after: 0.9, shot: 'close', act: 'idle' },
  { id: 'bad', who: 'gloomfist', text: '...Bad example.', say: '...Bad example.', after: 0.2, shot: 'extreme', act: 'idle' },
  { id: 'gary', who: 'gary', text: "(It's at forty-nine percent, sir.)", say: "Um. It's at forty-nine percent, sir.", after: 0.15, shot: 'gary', act: 'idle' },
  { id: 'soul', who: 'gloomfist', text: 'Forty-nine percent soul, Gary.', say: 'Forty-nine percent soul, Gary.', after: 0.35, shot: 'medium', act: 'idle' },
  { id: 'tag', who: 'gloomfist', text: 'Make your own garbage. By hand.', say: 'Make your own garbage. By hand.', after: 0.25, shot: 'pose', act: 'win' },
  { id: 'end', who: 'card', text: TAG, hold: 1.5, after: 0, shot: 'end' },
];

/** Shots: where the camera sits, as an azimuth, a height on the hero and a distance, in meters. */
export const SHOTS = {
  card: { azimuth: 0, height: 0.9, distance: 5.2, drift: 0 },
  wide: { azimuth: -0.32, height: 0.62, distance: 4.4, drift: 0.12 },
  medium: { azimuth: 0.12, height: 0.82, distance: 2.1, drift: 0.05 },
  close: { azimuth: -0.06, height: 0.93, distance: 0.95, drift: 0.02 },
  extreme: { azimuth: 0.02, height: 0.94, distance: 0.6, drift: 0.01, push: 0.1 },
  gary: { at: 'chair', azimuth: 0, height: 0, distance: 0, drift: 0 },
  pose: { azimuth: -0.2, height: 0.56, distance: 5.0, drift: 0.08, low: true },
  end: { azimuth: 0, height: 0.6, distance: 4.8, drift: 0.04 },
};
