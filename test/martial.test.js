import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createHuman, CLIPS, STANCES, MOVES, BOWS, BLADE_MOVES } from '../src/people/index.js';
import { Skeleton } from '../src/models/rig.js';
import { bones } from '../src/people/human/skeleton.js';
import { moveHuman } from '../src/people/human/motion.js';
import { BOWS as BOW_DATA, MOVE_DATA, mirrorPose, STANCE_DATA } from '../src/people/human/martial.js';
import { BREAKING } from '../src/people/human/breaking.js';
import { DANCES, DANCE_DATA, lowest } from '../src/people/human/dance.js';
import { createBaseballBat, createGreatsword, createKatana, createKrystalSword } from '../src/weapons/index.js';
import { createPutter } from '../src/props/index.js';

const posed = (sex, state, style = {}) => {
  const k = new Skeleton(bones(sex));
  moveHuman(k, state, style);
  k.compute();
  return k;
};
/** The height of the lowest point of each foot's sole. */
const soles = (k) => ['L', 'R'].map((S) => {
  const foot = k.pivots[k.index.get(`foot${S}`)], toes = k.pivots[k.index.get(`toes${S}`)];
  return Math.min(k.point(`foot${S}`, [foot[0], 0, foot[2] - 0.05])[1], k.point(`toes${S}`, [toes[0], 0, toes[2] + 0.045])[1]);
});
const rots = (k) => k.pose.flatMap((p) => [...p.rot, ...p.move]);

test('kicks release smoothly and dance steps return to the support foot', () => {
  for (const sex of ['male', 'female']) {
    const k = new Skeleton(bones(sex));
    function check(state, style, bone, seconds, maxStep) {
      let last;
      const count = Math.ceil(seconds * 120);
      for (let i = 0; i <= count; i++) {
        k.reset();
        moveHuman(k, { ...state, time: seconds * i / count, t: i / count }, style);
        k.compute();
        const p = k.point(bone, k.pivots[k.index.get(bone)]);
        if (last) {
          const step = Math.hypot(...p.map((v, j) => v - last[j]));
          assert.ok(step < maxStep, `${sex} ${state.dance ?? style.attack ?? state.clip} ${bone} at ${i}: ${step} m`);
        }
        last = p;
      }
    }
    for (const [attack, foot, seconds] of [
      ['front-kick', 'R', 0.9], ['knee', 'R', 0.7], ['stop-kick', 'L', 1.2],
      ['teep', 'L', 1.2], ['side-kick', 'L', 1.03], ['lunge', 'R', 1.2],
    ]) check({ clip: 'attack' }, { attack }, 'foot' + foot, seconds, 0.15);
    for (const dance of ['jig', 'robot', 'toprock']) {
      for (const foot of ['footL', 'footR']) check({ clip: 'dance', dance }, {}, foot, DANCE_DATA[dance].period, 0.15);
    }
    check({ clip: 'run' }, {}, 'hips', 2 * Math.PI / 15, 0.02);
  }
});

test('the fighting vocabulary is listed', () => {
  assert.ok(CLIPS.includes('stance') && CLIPS.includes('bow'));
  for (const s of ['boxing', 'karate', 'horse', 'crane', 'muaythai', 'taekwondo', 'fencing', 'kendo', 'hasso', 'waki', 'gedan', 'taiji', 'tiger', 'cat', 'wingchun', 'beckon', 'seiza', 'jodan', 'iai', 'batter', 'krav', 'fence', 'jkd', 'ginga', 'wrestling', 'sumo']) assert.ok(STANCES.includes(s), s);
  for (const m of ['jab', 'cross', 'hook', 'uppercut', 'elbow', 'palm', 'shuto', 'front-kick', 'roundhouse', 'side-kick', 'knee', 'back-kick', 'rising', 'sweep', 'lunge', 'parry', 'riposte', 'whirl', 'chain-punch', 'tiger-claw', 'crane-strike', 'sweep-kick', 'high-block', 'low-block', 'nukitsuke', 'chiburi', 'noto', 'men', 'swing', 'bunt', 'hammerfist', 'groin-kick', 'burst', 'headbutt', 'teep', 'slip', 'weave', 'superman', 'backfist', 'axe-kick', 'straight-lead', 'stop-kick', 'meia-lua', 'esquiva', 'sprawl', 'shoot', 'shiko', 'tsuppari']) assert.ok(MOVES.includes(m), m);
  assert.deepEqual([...BLADE_MOVES].sort(), ['bunt', 'chiburi', 'lunge', 'men', 'noto', 'nukitsuke', 'parry', 'riposte', 'rising', 'sweep', 'swing', 'whirl']);
  assert.deepEqual(Object.keys(BOWS), Object.keys(BOW_DATA));
  assert.ok(BOWS.zarei, 'the kneeling bow');
});

test('every stance has its feet on the floor, for him and for her, whichever foot leads', () => {
  for (const sex of ['male', 'female']) {
    for (const stance of STANCES.filter((s) => !STANCE_DATA[s].kneeling)) {
      for (const lead of ['L', 'R']) {
        const k = posed(sex, { clip: 'stance', time: 0.7 }, { stance, lead, armed: STANCE_DATA[stance].armed ? lead : null });
        const [l, r] = soles(k);
        assert.ok(Math.abs(Math.min(l, r)) < 0.003, `${sex} ${stance} ${lead}: the lowest sole is on the floor (${Math.min(l, r)})`);
        // Both planted, except the crane's drawn-up leg.
        if (stance !== 'crane') assert.ok(Math.max(l, r) < 0.04, `${sex} ${stance} ${lead}: the other foot is down too (${Math.max(l, r)})`);
      }
    }
  }
});

test('seiza and the kneeling bow rest on the knees, with the hips down on the heels', () => {
  for (const sex of ['male', 'female']) {
    const knee = (k) => ['L', 'R'].map((S) => k.point(`shin${S}`, k.pivots[k.index.get(`shin${S}`)])[1]);
    const hips = (k) => k.point('hips', k.pivots[k.index.get('hips')])[1];
    const sit = posed(sex, { clip: 'stance', time: 0 }, { stance: 'seiza' });
    for (const y of knee(sit)) assert.ok(Math.abs(y - 0.05) < 0.003, `${sex}: a knee is on the floor (${y})`);
    assert.ok(hips(sit) < 0.35, `${sex}: sat back on the heels (hips at ${hips(sit).toFixed(2)})`);
    const down = posed(sex, { clip: 'bow', t: 0.5, bow: 'zarei' });
    for (const y of knee(down)) assert.ok(Math.abs(y - 0.05) < 0.003, `${sex}: and still on them bowing`);
    assert.ok(down.point('head', down.pivots[down.index.get('head')])[1] < sit.point('head', sit.pivots[sit.index.get('head')])[1] - 0.06, `${sex}: the head goes down`);
  }
});

test('a stance mirrored is the mirror of it', () => {
  for (const stance of ['boxing', 'karate', 'taekwondo']) {
    const a = posed('male', { clip: 'stance', time: 0 }, { stance, lead: 'L' }), b = posed('male', { clip: 'stance', time: 0 }, { stance, lead: 'R' });
    for (const [x, y] of [['handL', 'handR'], ['footL', 'footR'], ['thighL', 'thighR']]) {
      const p = a.point(x, a.pivots[a.index.get(x)]), q = b.point(y, b.pivots[b.index.get(y)]);
      assert.ok(Math.abs(p[0] + q[0]) < 0.02 && Math.abs(p[1] - q[1]) < 0.02 && Math.abs(p[2] - q[2]) < 0.02, `${stance} ${x}`);
    }
  }
  const m = mirrorPose({ armL: [1, 2, 3], '@hips': [0.1, 0.2, 0.3] });
  assert.deepEqual(m.armR, [1, -2, -3]);
  assert.deepEqual(m['@hips'], [-0.1, 0.2, 0.3]);
});

test('every move leaves from its stance and comes back to it, and the feet stay planted at both ends', () => {
  // (The sheathing starts with the sword drawn, and ends in the stance.)
  for (const move of MOVES.filter((m) => m !== 'noto')) {
    const home = { unarmed: null };
    const style = { attack: move, armed: BLADE_MOVES.includes(move) ? 'R' : null };
    const at0 = posed('male', { clip: 'attack', t: 0, time: 0 }, style), at1 = posed('male', { clip: 'attack', t: 1, time: 0 }, style);
    // The whirl and the back kick turn right round: the same pose, a full turn on.
    const a = rots(at0), b = rots(at1);
    a.forEach((v, i) => {
      const d = Math.abs(v - b[i]);
      assert.ok(d < 1e-6 || Math.abs(d - 2 * Math.PI) < 1e-6, `${move}: bone value ${i} is the same at the end as at the start`);
    });
    for (const k of [at0, at1]) assert.ok(Math.abs(Math.min(...soles(k))) < 0.003, `${move}: planted`);
    void home;
  }
});

test('a kick lifts the foot and keeps the other planted, and a punch reaches', () => {
  const mid = (move, t) => posed('male', { clip: 'attack', t, time: 0 }, { attack: move });
  for (const [move, t] of [['front-kick', 0.44], ['roundhouse', 0.46], ['side-kick', 0.46], ['knee', 0.44]]) {
    const k = mid(move, t), s = soles(k);
    assert.ok(Math.abs(Math.min(...s)) < 0.003, `${move}: one foot on the floor`);
    assert.ok(Math.max(...s) > 0.35, `${move}: the other is well off it (${Math.max(...s).toFixed(2)})`);
  }
  for (const [move, t, hand] of [['jab', 0.34, 'handL'], ['cross', 0.38, 'handR']]) {
    const k = mid(move, t), p = k.point(hand, k.pivots[k.index.get(hand)]), r = k.point(hand, k.pivots[k.index.get(hand)]);
    assert.ok(p[2] > 0.45 && r[1] > 1.1 && r[1] < 1.6, `${move}: the fist is out at shoulder height (${p.map((v) => v.toFixed(2))})`);
  }
});

test('the bow folds from the hips and comes back up', () => {
  const head = (t, bow) => { const k = posed('male', { clip: 'bow', t, bow }); return k.point('head', k.pivots[k.index.get('head')]); };
  for (const bow of Object.keys(BOWS)) {
    const up = head(0, bow), down = head(0.5, bow), back = head(1, bow);
    assert.ok(down[1] < up[1] - 0.01 && down[2] > up[2] + 0.03, `${bow}: the head goes down and forward`);
    assert.ok(Math.hypot(back[0] - up[0], back[1] - up[1], back[2] - up[2]) < 0.005, `${bow}: and back up`);
  }
  assert.ok(head(0.5, 'deep')[1] < head(0.5, 'rei')[1] - 0.04, 'the formal bow is lower');
  const k = posed('male', { clip: 'bow', t: 0.5, bow: 'rei' });
  assert.ok(Math.abs(Math.min(...soles(k))) < 0.003, 'his feet stay on the floor');
});

test('he fights in his body: stances, moves and a bow pose the mesh, a blade held with both hands in kendo', () => {
  const man = createHuman(GFX, { detail: 0.5 });
  const finite = () => { const p = man.body.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 97) assert.ok(Number.isFinite(p[i])); };
  for (const stance of ['boxing', 'horse', 'crane']) { man.setStyle({ stance }); man.pose({ clip: 'stance', time: 0.3 }); finite(); }
  man.setStyle({ stance: 'boxing' });
  assert.ok(man.hands, 'hands can be shaped');
  for (const move of MOVES.filter((m) => !BLADE_MOVES.includes(m))) { man.setStyle({ attack: move }); for (const t of [0.2, 0.4, 0.8]) { man.pose({ clip: 'attack', t, time: 0 }); finite(); } }
  man.pose({ clip: 'bow', t: 0.5, bow: 'deep' });
  finite();
  const sword = createKrystalSword(GFX);
  man.hold(sword);
  man.setStyle({ stance: 'kendo' });
  man.pose({ clip: 'stance', time: 0 });
  const b = sword.gripBounds, y = Math.max((b.bottom + b.top) / 2, b.top - 0.05), second = Math.max(b.bottom + 0.03, y - 0.085);
  const e = sword.group.matrix.elements, at = [e[4] * second + e[12], e[5] * second + e[13], e[6] * second + e[14]];
  const p = man.point('handL', [0.283, 0.79, 0.04]);
  assert.ok(Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) < 0.06, 'the left hand is on the sword in kendo\'s middle guard');
  for (const move of BLADE_MOVES) { man.setStyle({ attack: move, stance: undefined }); for (const t of [0.2, 0.45, 0.8]) { man.pose({ clip: 'attack', t, time: 0 }); finite(); } }
  man.release('R');
  man.setStyle({});
});

test('no stance, move or bow puts an arm through his body, man or woman, slim or heavy', () => {
  for (const [sex, build] of [['male', 'average'], ['male', 'heavy'], ['female', 'average'], ['female', 'heavy']]) {
    const who = createHuman(GFX, { detail: 0.5, sex, glasses: null });
    who.customize({ build, weight: build === 'heavy' ? 1 : 0 });
    const check = (what, state, style) => {
      who.setStyle(style);
      who.pose(state);
      const d = who.armDepth();
      // (A couple of millimeters: the same tolerance as the other clips, a little over for the sword's second hand.)
      assert.ok(Math.max(d.L, d.R) < 0.005, `${sex} ${build} ${what}: an arm ${(Math.max(d.L, d.R) * 1000).toFixed(1)} mm in`);
    };
    for (const stance of STANCES.filter((s) => !STANCE_DATA[s].armed)) check(`stance ${stance}`, { clip: 'stance', time: 0.5 }, { stance });
    for (const move of MOVES.filter((m) => !BLADE_MOVES.includes(m))) for (const t of [0.1, 0.22, 0.34, 0.46, 0.7]) check(`${move}@${t}`, { clip: 'attack', t, time: 0 }, { attack: move });
    for (const bow of Object.keys(BOWS)) for (const t of [0.15, 0.3, 0.5, 0.7]) check(`bow ${bow}@${t}`, { clip: 'bow', t, bow }, {});
    // With a sword in the hand: the blade stances and moves, the second hand on the grip in kendo and hasso.
    who.hold(createKrystalSword(GFX));
    for (const stance of STANCES.filter((s) => STANCE_DATA[s].armed)) check(`stance ${stance}`, { clip: 'stance', time: 0.5 }, { stance });
    for (const move of BLADE_MOVES) for (const t of [0.1, 0.22, 0.34, 0.46, 0.7]) check(`${move}@${t}`, { clip: 'attack', t, time: 0 }, { attack: move });
    who.release('R');
    // And the bat, in both hands: the batter's stance, the swing through its contact and its follow-through, the bunt.
    who.hold(createBaseballBat(GFX));
    check('stance batter', { clip: 'stance', time: 0.5 }, { stance: 'batter' });
    for (const move of ['swing', 'bunt']) for (const t of [0.1, 0.22, 0.34, 0.42, 0.5, 0.62, 0.8, 0.9]) check(`${move}@${t} with the bat`, { clip: 'attack', t, time: 0 }, { attack: move });
    who.release('R');
  }
});

test('a weapon held in both hands keeps both arms out of his body through every swing, thrust and sweep', () => {
  const worst = [];
  for (const [sex, features, label] of [['male', { build: 'stocky' }, 'stocky'], ['female', { build: 'athletic' }, 'athletic'], ['female', { build: 'heavy' }, 'heavy']]) {
    const who = createHuman(GFX, { detail: 0.5, sex, glasses: null, features });
    for (const [name, make] of [['katana', createKatana], ['greatsword', createGreatsword], ['putter', createPutter]]) {
      who.hold(make(GFX));
      for (const move of ['slash', 'thrust', 'chop', 'smite', 'sweep', 'rising', 'men']) {
        who.setStyle({ attack: move });
        // Frame after frame, as a game poses it (the second hand follows the grip from one to the next).
        for (let t = 0.04; t < 0.97; t += 0.04) {
          who.pose({ clip: 'attack', t, time: 0 });
          const d = who.armDepth();
          const in_ = Math.max(d.L, d.R);
          if (in_ >= 0.005) worst.push(`${sex} ${label} ${name} ${move}@${t.toFixed(2)}: an arm ${(in_ * 1000).toFixed(1)} mm in`);
        }
      }
      who.release('R');
    }
  }
  assert.deepEqual(worst, []);
});

test('a breaker stands on what is on the floor: it does not slide, and no joint jumps', () => {
  const planted = { 'six-step': 0.2, 'coffee-grinder': 0.2, flare: 0.2, worm: 0.02, 'baby-freeze': 0.02, 'air-freeze': 0.02 };
  for (const sex of ['male', 'female']) {
    for (const name of Object.keys(BREAKING)) {
      const { period } = DANCE_DATA[name], n = Math.round(period * 240), step = period / n, joints = ['handL', 'handR', 'foreL', 'foreR', 'shinL', 'shinR', 'footL', 'footR', 'head'];
      let last = null, slid = 0;
      for (let i = 0; i <= n; i++) {
        const k = posed(sex, { clip: 'dance', time: i * step, dance: name }), now = joints.map((j) => k.point(j, k.pivots[k.index.get(j)]));
        now.forEach((p, j) => {
          if (!last) return;
          const by = Math.hypot(...p.map((v, a) => v - last[j][a])) / step;
          assert.ok(by < 15, `${sex} ${name} ${joints[j]} at ${(i / n).toFixed(3)}: ${by.toFixed(1)} m/s`);
          // A palm that is down (its wrist at the height it is put at, and not on its way) stays where it is.
          if (j < 2 && Math.abs(p[1] - last[j][1]) < 1e-5 && p[1] < 0.06) slid = Math.max(slid, by);
        });
        last = now;
      }
      if (planted[name]) assert.ok(slid < planted[name], `${sex} ${name}: a palm on the floor slides at ${slid.toFixed(3)} m/s`);
    }
  }
});

test('every dance loops exactly, keeps its feet (or whatever he is down on) on the floor, nothing through it, and moves', () => {
  for (const sex of ['male', 'female']) {
    for (const name of DANCES) {
      const at = (t) => posed(sex, { clip: 'dance', time: t, dance: name });
      const period = DANCE_DATA[name].period;
      for (const t of [0, 0.31, 0.77]) {
        const a = rots(at(t)), b = rots(at(t + period));
        // (To within the breathing, which has a beat of its own: the collarbones' hundredth of a radian.)
        a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.03, `${sex} ${name}: a whole loop on is the same pose (bone value ${i}: ${v} then ${b[i]})`));
      }
      let moved = 0;
      for (let i = 0; i < 16; i++) {
        const k = at((i / 16) * period), [l, r] = soles(k), low = lowest(k);
        // Down on the floor (a breaker's back, head or hands), it is whatever of him is lowest that is on it.
        if (DANCE_DATA[name].ground === 'body') assert.ok(Math.abs(low) < 0.004, `${sex} ${name}@${i}: on the floor (${low})`);
        // (Danced on spots on the floor, it may be his hands that are down, and no foot.)
        else if (DANCE_DATA[name].ground === 'spots') assert.ok(low < 0.06, `${sex} ${name}@${i}: on the floor (${low})`);
        else assert.ok(Math.abs(Math.min(l, r)) < 0.004, `${sex} ${name}@${i}: a foot on the floor`);
        assert.ok(low > -0.02, `${sex} ${name}@${i}: nothing of him through the floor (${low})`);
        // (His hand; or his head or a foot, when it is his hands that he is on.)
        for (const j of ['handL', 'head', 'footL']) {
          const p = k.point(j, k.pivots[k.index.get(j)]), q = at(0).point(j, k.pivots[k.index.get(j)]);
          moved = Math.max(moved, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
        }
      }
      assert.ok(moved > 0.03, `${sex} ${name}: it moves`);
    }
  }
  for (const name of ['disco', 'toprock', 'six-step', 'coffee-grinder', 'flare', 'windmill', 'backspin', 'headspin', 'worm', 'baby-freeze', 'air-freeze', 'cossack', 'can-can', 'sprinkler', 'running-man', 'vogue']) assert.ok(DANCES.includes(name), name);
  // Faster is the same dance sooner.
  const slow = rots(posed('male', { clip: 'dance', time: 0.4, speed: 1, dance: 'bounce' })), fast = rots(posed('male', { clip: 'dance', time: 0.2, speed: 2, dance: 'bounce' }));
  slow.forEach((v, i) => assert.ok(Math.abs(v - fast[i]) < 0.03));
});

test('the batter stands side-on with the bat back by his rear shoulder, swings it level through the ball and wraps it round', () => {
  const man = createHuman(GFX, { detail: 0.5 });
  const bat = createBaseballBat(GFX);
  man.hold(bat);
  const aim = () => { const e = bat.group.matrix.elements; return { up: [e[4], e[5], e[6]], at: [e[12], e[13], e[14]] }; };
  const stand = () => { man.setStyle({ stance: 'batter', armed: 'R' }); man.pose({ clip: 'stance', time: 0 }); return aim(); };
  const ready = stand();
  // Up and back toward the catcher (behind him, -z), not forward at the pitcher.
  assert.ok(ready.up[1] > 0.6 && ready.up[2] < -0.3, `the bat is up and back (${ready.up.map((v) => v.toFixed(2))})`);
  // Both hands are on its handle, one above the other: the left hand is near the knob, the right above it.
  const grip = (S) => { const o = man.point(`hand${S}`, [S === 'L' ? 0.283 : -0.283, 0.79, 0.04]); return Math.hypot(o[0] - ready.at[0], o[1] - ready.at[1], o[2] - ready.at[2]); };
  assert.ok(grip('L') < 0.25 && grip('R') < 0.25, 'both hands are at the knob end of the bat');
  const swung = (t) => { man.setStyle({ attack: 'swing', stance: 'batter', armed: 'R' }); man.pose({ clip: 'attack', t, time: 0 }); return aim(); };
  const contact = swung(0.42);
  assert.ok(Math.abs(contact.up[1]) < 0.3 && contact.up[0] < -0.8, `at contact the bat is level, out across the plate (${contact.up.map((v) => v.toFixed(2))})`);
  const through = swung(0.5), finish = swung(0.62);
  assert.ok(through.up[2] > 0.5, 'it sweeps round toward the pitcher after contact');
  assert.ok(finish.up[1] > 0.3 && finish.up[2] < -0.5, 'and finishes up and back over the front shoulder');
  const bunt = (() => { man.setStyle({ attack: 'bunt', stance: 'batter', armed: 'R' }); man.pose({ clip: 'attack', t: 0.46, time: 0 }); return aim(); })();
  assert.ok(Math.abs(bunt.up[1]) < 0.2 && bunt.up[2] > 0.6, `the bunt holds the bat level out at the pitcher (${bunt.up.map((v) => v.toFixed(2))})`);
  // A left-handed batter is the mirror of a right-handed one (the bat in the left hand, the stance reflected).
  man.release('R');
  man.hold(bat, { hand: 'L' });
  man.setStyle({ stance: 'batter', armed: 'L' });
  man.pose({ clip: 'stance', time: 0 });
  const lefty = aim();
  assert.ok(lefty.up[2] < -0.3 && lefty.up[1] > 0.6, 'a left-hander has it back too');
  assert.ok(Math.abs(lefty.up[0] + ready.up[0]) < 0.25, 'and leans it the other way across');
  man.release('L');
  man.setStyle({});
});

test('the batter\'s wrists stay wrists: neither hand folds far back on its forearm through the stance, the swing or the bunt', () => {
  const man = createHuman(GFX, { detail: 0.5, glasses: null });
  man.hold(createBaseballBat(GFX));
  const sk = man.skeleton, pivot = (n) => sk.pivots[sk.index.get(n)];
  // The angle between the forearm (elbow to wrist) and the hand (wrist to the knuckles), in degrees: 6 or so for a hand at rest.
  const fold = (S) => {
    const e = man.point(`fore${S}`, pivot(`fore${S}`)), w = man.point(`hand${S}`, pivot(`hand${S}`)), k = man.point(`hand${S}`, pivot(`middle1${S}`));
    const a = [w[0] - e[0], w[1] - e[1], w[2] - e[2]], b = [k[0] - w[0], k[1] - w[1], k[2] - w[2]];
    return Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b))) * 180 / Math.PI;
  };
  const worst = [];
  man.setStyle({ stance: 'batter', armed: 'R' });
  for (let i = 0; i <= 10; i++) { man.pose({ clip: 'stance', time: i / 10 }); worst.push(['stance', i / 10, fold('R'), fold('L')]); }
  for (const move of ['swing', 'bunt']) {
    man.setStyle({ attack: move, stance: 'batter', armed: 'R' });
    for (let i = 0; i <= 40; i++) { man.pose({ clip: 'attack', t: i / 40, time: 0 }); worst.push([move, i / 40, fold('R'), fold('L')]); }
  }
  for (const [what, t, r, l] of worst) assert.ok(Math.max(r, l) < 48, `${what}@${t}: the wrist folds ${Math.max(r, l).toFixed(0)}° (right ${r.toFixed(0)}°, left ${l.toFixed(0)}°)`);
});

test('the training program: Krav Maga and the rest do what they say, a foot always on the floor', () => {
  const at = (attack, t, sex = 'male') => posed(sex, { clip: 'attack', t, time: 0 }, { attack });
  const pt = (k, bone) => k.point(bone, k.pivots[k.index.get(bone)]);
  for (const sex of ['male', 'female']) {
    for (const move of ['hammerfist', 'groin-kick', 'burst', 'headbutt', 'teep', 'slip', 'weave', 'superman', 'backfist', 'axe-kick', 'straight-lead', 'stop-kick', 'meia-lua', 'esquiva', 'sprawl', 'shoot', 'shiko', 'tsuppari']) {
      for (let i = 0; i <= 20; i++) assert.ok(Math.abs(Math.min(...soles(at(move, i / 20, sex)))) < 0.003, `${sex} ${move}@${i / 20}: a foot on the floor`);
    }
  }
  // The kicks leave the floor: the groin kick and the teep to the middle, the axe kick and the half moon high.
  for (const [move, t, high] of [['groin-kick', 0.4, 0.28], ['teep', 0.42, 0.5], ['axe-kick', 0.38, 0.9], ['meia-lua', 0.5, 0.8], ['shiko', 0.4, 0.3], ['stop-kick', 0.4, 0.1]]) {
    assert.ok(Math.max(...soles(at(move, t))) > high, `${move}: the foot is up (${Math.max(...soles(at(move, t))).toFixed(2)} m)`);
  }
  // The hammerfist is raised above the head and brought down to the chest.
  const up = at('hammerfist', 0.22), down = at('hammerfist', 0.42);
  assert.ok(pt(up, 'handR')[1] > pt(up, 'head')[1], 'the hammer is raised over the head');
  assert.ok(pt(down, 'handR')[1] < pt(up, 'handR')[1] - 0.25, 'and comes down to the chest');
  // The burst: the rear fist reaches while the lead forearm stands up beside the head.
  const b = at('burst', 0.4), still = at('burst', 0);
  assert.ok(pt(b, 'handR')[2] - pt(still, 'handR')[2] > 0.3, 'the counter punch goes out');
  assert.ok(pt(b, 'handL')[1] > pt(b, 'foreL')[1] + 0.15, 'the defending forearm is upright');
  // The evasions take the head down and away.
  for (const [move, t] of [['slip', 0.35], ['weave', 0.42], ['esquiva', 0.42], ['sprawl', 0.4], ['shoot', 0.45]]) {
    assert.ok(pt(at(move, t), 'head')[1] < pt(at(move, 0), 'head')[1] - 0.08, `${move}: the head goes down`);
  }
  // The straight lead and the shoot close the distance.
  assert.ok(pt(at('straight-lead', 0.3), 'hips')[2] > pt(at('straight-lead', 0), 'hips')[2] + 0.1, 'the straight lead steps in');
  assert.ok(pt(at('shoot', 0.45), 'hips')[2] > pt(at('shoot', 0), 'hips')[2] + 0.25, 'the shot penetrates');
});

test('from every stance a move can be made from, either lead, no knee bends backward and no foot goes through the floor', () => {
  const k = new Skeleton(bones('male'));
  const bad = [];
  for (const move of MOVES) for (const stance of MOVE_DATA[move].from) for (const lead of ['L', 'R']) {
    const style = { attack: move, stance, lead, armed: MOVE_DATA[move].armed ? lead : null };
    for (let i = 0; i <= 20; i++) {
      k.reset();
      moveHuman(k, { clip: 'attack', t: i / 20, time: 0 }, style);
      k.compute();
      const s = soles(k);
      if (Math.abs(Math.min(...s)) > 0.003) bad.push(`${move} from ${stance}/${lead}@${i / 20}: the lowest sole at ${Math.min(...s).toFixed(3)}`);
      for (const S of ['L', 'R']) if (k.bone(`shin${S}`).rot[0] < 0) bad.push(`${move} from ${stance}/${lead}@${i / 20}: the ${S} knee bent backward`);
    }
  }
  assert.deepEqual(bad, []);
});
