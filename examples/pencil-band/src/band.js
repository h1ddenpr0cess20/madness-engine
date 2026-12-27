/** The band: five people with their instruments, on their marks. Each is posed only when somebody is looking. */
import * as GFX from 'madness-engine/gfx';
import { createClaudecaster, createClaudegear, createDrumKit, createMicrophone } from 'madness-engine/instruments';
import { layoutOf, ORIGIN } from 'madness-engine/instruments/drumkit/layout';
import { createShonen } from 'madness-engine/people/shonen';
import * as SHE from 'madness-engine/people/shonen/heroine';
import * as XX from 'madness-engine/people/shonen/model_xx';

export const WHO = Object.freeze(['voice', 'lead', 'rhythm', 'bass', 'drums']);
export const ROLES = Object.freeze({ voice: 'Vocals', lead: 'Lead guitar', rhythm: 'Rhythm guitar', bass: 'Bass', drums: 'Drums' });
/** Where each stands: across (his left +), to the front, and how far turned. */
export const MARKS = Object.freeze({ voice: { at: [0, 1.7], turn: 0 }, lead: { at: [-1.3, 1.0], turn: 0.2 }, rhythm: { at: [-2.35, -0.1], turn: 0.3 }, bass: { at: [1.75, 0.8], turn: -0.25 }, drums: { at: [0.75, -1.25], turn: -0.06 } });
/** How high the drums are set above the rest, m. */
export const RISER = 0.42;
/** What they come on in. (Clothes: 'biker', 'tee' or 'skirt'; `top` is the jacket, the tee or the skirt.) */
export const LINEUP = Object.freeze({
  voice: { clothes: 'skirt', hairstyle: 'twintails', hair: '#f0568c', iris: '#3bb6c9', skin: '#ffd9bf', top: '#c3203a', under: '#17161f', legs: '#241f2c', belt: '#101014', print: '#ffffff', ring: '#ffffff', metal: '#e8d070', shoes: '#17161f' },
  lead: { clothes: 'biker', hairstyle: 'spiky', hair: '#f2d34f', iris: '#d2382c', skin: '#f7cfae', top: '#22222b', under: '#f1efe6', legs: '#20304e', belt: '#8c1d2a', print: '#e0242c', ring: '#1b1b22', metal: '#e6e6f0', shoes: '#c3271f', gear: '#d5262b' },
  rhythm: { clothes: 'tee', hairstyle: 'bob', hair: '#2fb3a4', iris: '#7a4fd0', skin: '#efc6a2', top: '#5b3fa8', under: '#17161f', legs: '#1b1b22', belt: '#0f0f13', print: '#ffd84a', ring: '#ffffff', metal: '#d8d8e0', shoes: '#f0efe8', gear: '#f2ead2' },
  bass: { clothes: 'biker', hairstyle: 'cornrows', hair: '#2a1b1c', iris: '#6d4a20', skin: '#8a5636', top: '#b5631f', under: '#1a1a22', legs: '#2b2a33', belt: '#1a1a1f', print: '#ffb52e', ring: '#f3ead2', metal: '#f0d890', shoes: '#efe7d2', gear: '#1f6f6a' },
  drums: { clothes: 'tee', hairstyle: 'pompadour', hair: '#5a4fd6', iris: '#2f8f4a', skin: '#e0a878', top: '#f3efe2', under: '#17161f', legs: '#2f4668', belt: '#17161d', print: '#ff5a3c', ring: '#1f1f28', metal: '#d8d8e0', shoes: '#d5262b', gear: '#ff7a3c' },
});
export const CLOTHES = Object.freeze({ biker: 'Biker jacket', tee: 'Band tee', skirt: 'Tee and skirt' });
const lookOf = (d) => ({ uniform: d.clothes, hairstyle: d.hairstyle, hair: d.hair, iris: d.iris, skin: d.skin, gi: d.top, midnight: d.under, pants: d.legs, belt: d.belt, emblem: d.print, ring: d.ring, gold: d.metal, boots: d.shoes });
const mixed = (v) => Math.min(1, Math.max(0, v)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, v)));

/** `rested` is awaited between one and the next, so that a page is not held up while they get dressed. */
export async function createBand({ lineup = LINEUP, pixelRatio = 1, rested = () => {} } = {}) {
  const scene = new GFX.Scene(), people = {}, things = {}, wear = structuredClone(lineup), posed = {}, kit = createDrumKit(GFX, { size: 'rock' });
  scene.add(new GFX.HemisphereLight('#ffffff', '#8888aa', 2)); kit.group.position.set(MARKS.drums.at[0], RISER, MARKS.drums.at[1]); kit.group.rotation.y = MARKS.drums.turn; scene.add(kit.group);
  const figures = { voice: { figure: SHE }, lead: {}, rhythm: { figure: XX }, bass: { figure: SHE }, drums: {} };
  for (const who of WHO) {
    const man = people[who] = createShonen(GFX, { ...figures[who], drawing: 'pencil' }); man.setDrawing('pencil', { pixelRatio }); scene.add(man.group);
    if (who === 'drums') { man.setShape({ shoulders: 1.08, chest: 1.06, arms: 1.12 }); things.drums = kit; } else { const { at, turn } = MARKS[who]; man.group.position.set(at[0], 0, at[1]); man.group.rotation.y = turn; }
    dress(who, wear[who]);
    if (who === 'lead' || who === 'rhythm') man.putOn(things[who] = createClaudecaster(GFX)); if (who === 'bass') man.putOn(things.bass = createClaudegear(GFX)); if (who === 'voice') man.singAt(things.voice = createMicrophone(GFX)); if (who === 'drums') man.sitAt(kit);
    paint(who); await rested(who);
  }
  function paint(who) { const { gear } = wear[who], thing = things[who]; if (gear && thing?.setColor) thing.setColor(gear); }
  function dress(who, d) { wear[who] = { ...wear[who], ...d }; people[who].setLook(lookOf(wear[who])); paint(who); posed[who] = null; }
  function posedAt(who, arr, beat) {
    const part = arr.where(beat), time = beat / 2, base = { clip: who === 'voice' ? 'sing' : 'play', time, part: arr.parts[who], groove: who === 'drums' ? arr.groove : undefined, tune: who === 'voice' ? arr.tune : undefined };
    if (who === 'voice' || who === 'drums') return base;
    // In the loud parts their heads go. (A beat to get into it, and one to get out.)
    const wild = (w) => w.part === 'chorus' || (w.part === 'solo' && who !== 'lead'), now = wild(part), into = part.bar * 4 + (beat % 4), left = part.bars * 4 - into, much = now ? mixed(into) * mixed(left) : 0;
    if (much <= 0) return base; const bang = { ...base, clip: 'dance', dance: 'headbang' };
    return much >= 1 ? bang : { ...bang, from: base, mix: much };
  }
  const api = {
    scene, people, things, kit, wear,
    /** Everybody in `show` as they are at `beat`, and nobody else in sight. (A crowd of them is moved thirty times a second, not all in the same picture.) */
    pose(arr, beat, show) {
      for (const who of WHO) {
        const on = show.includes(who), step = show.length > 2 ? 1 / 30 / arr.second : 0, at = step ? Math.max(0, Math.floor(beat / step + WHO.indexOf(who) / 5) - WHO.indexOf(who) / 5) * step : beat; people[who].group.visible = on; if (who === 'drums') kit.group.visible = on; if (!on) continue;
        const key = `${at} ${arr.name} ${arr.bpm} ${arr.song.seed}`; if (posed[who] === key) continue; posed[who] = key; people[who].pose(posedAt(who, arr, at));
      }
      scene.updateMatrixWorld(true);
    },
    /** Lets each of them work out where their fingers go in `arr`: a list of small jobs. */
    learn(arr) { return ['lead', 'rhythm', 'bass'].map((who) => () => { posed[who] = null; people[who].pose({ clip: 'play', time: 0, part: arr.parts[who] }); }); },
    dress(who, d) { dress(who, d); },
    /** A point of what `who` plays, in the world. */
    on(who, p) { return new GFX.Vector3(...p).applyMatrix4(things[who].group.matrixWorld).toArray(); },
    /** Between their lips. */
    mouth(who) { const man = people[who], k = man.skeleton, at = (n) => k.point(n, k.pivots[k.index.get(n)]), [a, b] = [at('lipUpper'), at('lipLower')]; return new GFX.Vector3(...a.map((v, i) => (v + b[i]) / 2)).applyMatrix4(man.group.matrixWorld).toArray(); },
    bone(who, name) { const man = people[who], k = man.skeleton; return new GFX.Vector3(...k.point(name, k.pivots[k.index.get(name)])).applyMatrix4(man.group.matrixWorld).toArray(); },
    rounds: roundsOf('rock'),
  };
  return api;
}

/** The round things of a kit, in its own frame: { at (the middle), u, w (across it, two ways), up, r, bronze }. */
function roundsOf(size) {
  const { drums, cymbals } = layoutOf(size), out = {};
  for (const [name, d] of Object.entries({ ...drums, ...cymbals })) {
    const front = name === 'kick', up = front ? [0, 0, 1] : d.up, at = front ? [d.at[0], d.at[1], d.at[2] + d.depth] : d.at;
    const n = new GFX.Vector3(...up), u = new GFX.Vector3(...(Math.abs(up[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0])).cross(n).normalize(), w = n.clone().cross(u);
    out[name] = { at: at.map((v, i) => (v - ORIGIN[i]) / 1000), u: u.toArray(), w: w.toArray(), up, r: d.r / 1000, bronze: name in cymbals };
  }
  return out;
}
