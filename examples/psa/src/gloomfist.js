/**
 * Gloomfist: a Zenith design on Solan's body. Black on black on black, a
 * gunmetal trim, one red core he is very proud of, a heavy brow and a mouth
 * that has never once smiled on camera. Pass it straight to createZenithHero.
 */
export const GLOOMFIST = Object.freeze({
  name: 'solan',
  callsign: 'Gloomfist',
  pattern: 'eclipse',
  hairStyle: 'crop',
  eyes: 'lightblue',
  parts: { cape: true, crest: true, collar: true, bracers: true, belt: true, cuffs: true },
  colors: {
    Suit: '#0b0b0e',
    Panels: '#18181d',
    Leather: '#050506',
    Alloy: '#3b3c44',
    Core: '#ff2414',
    Cape: '#070709',
    Skin: '#e9d2c4',
    Hair: '#0c0a09',
  },
  features: {
    Height: 2.02,
    Muscle: 0.22,
    Mass: 0.18,
    'V taper': 0.36,
    Waist: -0.12,
    Jaw: 0.5,
    Chin: 0.32,
    Cheekbones: 0.42,
    'Face shape': -0.12,
    'Brow height': -0.36,
    'Brow slope': 0.42,
    'Eye size': -0.22,
    'Lip volume': -0.25,
    'Mouth width': 0.12,
    'Nose bridge': 0.25,
    Smile: -0.18,
    Wind: 0.22,
  },
});

/** The face he holds between lines: a scowl. */
export const SCOWL = Object.freeze({ brows: -0.85, smile: -0.35, look: [0, 0], auto: true });
