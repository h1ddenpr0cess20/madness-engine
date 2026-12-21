/**
 * Guardrails: a 30-second PSA from Gloomfist, a supervillain who wants AI
 * kept on a leash, because ending the world is his job.
 *
 *     npm install && npm run dev
 *
 * The voice track (public/guardrails.mp3) and its timings (src/timing.json)
 * are baked from src/script.js by scripts/bake-voice.mjs. The picture plays
 * against the track's clock. `?t=12` starts 12 seconds in; `?capture=1`
 * plays nothing and hands `window.psa.seek(t)` to scripts/render.mjs.
 */
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage';
import { createZenithHero } from 'madness-engine/people';
import { createWoodChair } from 'madness-engine/props/wood-chair';

import { CUES, SHOTS, TITLE, TAG, FINE_PRINT } from './script.js';
import { GLOOMFIST, SCOWL } from './gloomfist.js';
import timing from './timing.json';

const params = new URLSearchParams(location.search);
const capture = params.has('capture');
const $ = (id) => document.getElementById(id);
const cues = CUES.map((cue, i) => ({ ...cue, ...timing.cues[i] }));
if (cues.some((c, i) => c.id !== timing.cues[i]?.id)) throw new Error('timing.json is out of date: run npm run bake');

// ———————————————————————————————————————————————— the set

const host = $('game');
const stage = await createStage(host, {
  label: 'psa',
  backdrop: '#020203',
  shadowSize: 2048,
  fixtures: 2,
  lens: { distance: 4, fov: 30 },
  lights: {
    hemisphere: { sky: '#8a93b0', ground: '#0a0808', intensity: 0.32 },
    key: { color: '#f4f1ff', intensity: 2.6, from: new GFX.Vector3(-0.55, 0.85, 0.75).normalize() },
    // From behind, red: a rim on the shoulders and the cape.
    fill: { color: '#ff3020', intensity: 1.2, offset: [3.5, 2.5, -6] },
  },
});
const { scene, camera } = stage;
stage.film.set({
  filter: 'contrast(1.14) saturate(0.92)',
  grain: 0.09,
  vignette: 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.78) 100%)',
});

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new GFX.Texture(c);
  map.colorSpace = GFX.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

/** The fist: a ring, four knuckles, a thumb across them. Drawn about (0, 0), `r` across. */
function fist(g, r) {
  g.lineWidth = r * 0.07;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
  const k = r * 0.2;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.roundRect(-r * 0.46 + i * k * 1.17, -r * 0.5, k, r * 0.62, k * 0.45);
    g.fill();
  }
  g.beginPath();
  g.roundRect(-r * 0.5, 0.02 * r, r * 0.86, r * 0.24, r * 0.12);
  g.fill();
  g.beginPath();
  g.roundRect(-r * 0.3, 0.3 * r, r * 0.6, r * 0.44, r * 0.06);
  g.fill();
}

const wallMap = canvas(2048, 1024, (g, w, h) => {
  // 170 pixels to the meter: the fist rings his head from where the camera stands.
  const head = [w / 2, h * 0.64];
  const glow = g.createRadialGradient(...head, 30, ...head, w * 0.5);
  glow.addColorStop(0, '#2e0e0b');
  glow.addColorStop(1, '#070607');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  // Panels, like a press room that cost too much.
  g.strokeStyle = 'rgba(255,255,255,0.035)';
  g.lineWidth = 4;
  for (let x = 0; x < w; x += 256) g.strokeRect(x + 10, 10, 236, h - 20);
  g.save();
  g.translate(head[0], head[1] - 40);
  g.fillStyle = g.strokeStyle = '#a3170e';
  fist(g, 150);
  g.restore();
  g.textAlign = 'center';
  for (const [x, lines] of [[w / 2 - 470, ['CONCERNED', 'SUPERVILLAINS']], [w / 2 + 470, ['FOR HUMAN-', 'MADE ART']]]) {
    g.fillStyle = '#8d1a12';
    g.font = '700 58px Georgia, serif';
    lines.forEach((line, i) => g.fillText(line, x, h * 0.5 + i * 66));
  }
  g.fillStyle = '#5e1611';
  g.font = '400 26px Georgia, serif';
  g.fillText('EST. LAST TUESDAY', w / 2 + 470, h * 0.5 + 118);
});
const wall = new GFX.Mesh(new GFX.PlaneGeometry(12, 6), new GFX.MeshStandardMaterial({ map: wallMap, roughness: 0.85 }));
wall.position.set(0, 3, -3.2);
wall.receiveShadow = true;
scene.add(wall);

const floor = new GFX.Mesh(new GFX.PlaneGeometry(24, 24), new GFX.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.86, metalness: 0 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Two banners, either side, hanging straight.
const bannerMap = canvas(256, 1024, (g, w, h) => {
  g.fillStyle = '#5a0c08';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#0a0a0b';
  g.fillRect(18, 0, w - 36, h);
  g.save();
  g.translate(w / 2, h * 0.3);
  g.fillStyle = g.strokeStyle = '#9b160e';
  fist(g, 80);
  g.restore();
});
for (const x of [-4.1, 4.1]) {
  const banner = new GFX.Mesh(new GFX.PlaneGeometry(0.9, 3.6), new GFX.MeshStandardMaterial({ map: bannerMap, roughness: 0.9, side: GFX.DoubleSide }));
  banner.position.set(x, 2.6, -3.0);
  scene.add(banner);
}

// Gary's chair: off to the side, out of the shot, where Gary has been since four.
const chair = createWoodChair(GFX, {});
const chairGroup = chair.group ?? chair;
chairGroup.position.set(2.6, 0, 1.2);
chairGroup.rotation.y = -2.1;
chairGroup.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
scene.add(chairGroup);
const clipboard = new GFX.Mesh(new GFX.BoxGeometry(0.23, 0.012, 0.32), new GFX.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.7 }));
clipboard.rotation.y = 0.4;
scene.add(clipboard);
const coffee = new GFX.Mesh(new GFX.CylinderGeometry(0.042, 0.035, 0.11, 20), new GFX.MeshStandardMaterial({ color: '#efe9de', roughness: 0.6 }));
coffee.castShadow = true;
scene.add(coffee);
{
  // On the seat, wherever this chair's seat is.
  chairGroup.updateMatrixWorld(true);
  const box = new GFX.Box3().setFromObject(chairGroup);
  const seat = Math.min(box.max.y, 0.47);
  clipboard.position.set(chairGroup.position.x, seat + 0.008, chairGroup.position.z);
  coffee.position.set(chairGroup.position.x + 0.32, 0.055, chairGroup.position.z + 0.18);
}

// A red glow off the wall behind him, and a cold one from below for the close-ups.
const [glow, under] = stage.fixtureLights;
Object.assign(glow, { intensity: 2.2, distance: 6, decay: 1.4 });
glow.color.set('#ff2a18');
glow.position.set(0, 2.4, -2.6);
Object.assign(under, { intensity: 0, distance: 3, decay: 1.6 });
under.color.set('#8fb0ff');

// ———————————————————————————————————————————————— the hero

const hero = await createZenithHero(GFX, GLOOMFIST);
hero.group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
scene.add(hero.group);
hero.face(SCOWL);
const core = [];
hero.group.traverse((o) => { if (o.isMesh && o.material.emissive && o.material.color.r > 0.6 && o.material.color.g < 0.3) core.push(o.material); });
const tall = hero.height;

// ———————————————————————————————————————————————— the cut

const lower = $('lower'), caption = $('caption'), card = $('card');
const cardHtml = {
  open: `<div class="seal">G</div><h1>${TITLE}</h1><p>from the Coalition of Concerned Supervillains</p>`,
  end: `<h1>${TAG}</h1><p>Human-made. Handcrafted. Probably bad.</p><small>${FINE_PRINT}</small>`,
};
const tags = {
  intro: ['GLOOMFIST', 'Supervillain · Concerned Artist'],
  gary: ['GARY', 'Off camera since 4 a.m.'],
};

const cueAt = (t) => {
  let i = 0;
  while (i < cues.length - 1 && cues[i + 1].start <= t) i++;
  return i;
};
const mouthAt = (t) => timing.mouth[Math.max(0, Math.min(timing.mouth.length - 1, Math.round(t * timing.fps)))] ?? 0;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** What the hero does on cue `i`: the act, carried on through the cards. */
function actOf(i) {
  for (let j = i; j >= 0; j--) if (cues[j].act) return cues[j].act;
  return 'idle';
}

let shown = { card: null, caption: null, lower: null };
function overlay(i, t) {
  const cue = cues[i];
  const cardId = cue.who === 'card' ? cue.id : null;
  if (cardId !== shown.card) {
    shown.card = cardId;
    card.innerHTML = cardId ? cardHtml[cardId] : '';
    card.classList.toggle('show', Boolean(cardId));
  }
  // A cue that joins adds to the caption before it; a card has none.
  let text = '';
  if (!cardId) {
    let j = i;
    while (j > 0 && cues[j].join) j--;
    const parts = [];
    for (let k = j; k <= i; k++) parts.push(cues[k].who === 'bleep' ? '<b>[BLEEP]</b>' : cues[k].text);
    text = parts.join(' ');
  }
  if (text !== shown.caption) {
    shown.caption = text;
    caption.innerHTML = text;
    caption.className = cue.who === 'gary' ? 'gary' : '';
  }
  const tag = tags[cue.id] && t - cue.start < 2.6 ? cue.id : null;
  if (tag !== shown.lower) {
    shown.lower = tag;
    if (tag) [lower.firstChild.textContent, lower.lastChild.textContent] = tags[tag];
    lower.classList.toggle('show', Boolean(tag));
  }
}

const aim = new GFX.Vector3(), from = new GFX.Vector3();
function frame(t) {
  const i = cueAt(t), cue = cues[i];
  const into = Math.max(0, t - cue.start), span = Math.max(0.01, (cues[i + 1]?.start ?? timing.duration) - cue.start);
  const p = Math.min(1, into / span);
  overlay(i, t);

  // The camera: a hard cut on every cue, then a slow creep.
  const shot = SHOTS[cue.shot];
  const azimuth = shot.azimuth + shot.drift * (p - 0.5);
  const distance = shot.distance * (1 - (shot.push ?? 0) * smooth(p));
  if (shot.at === 'chair') {
    aim.set(chairGroup.position.x, 0.62, chairGroup.position.z);
    from.set(aim.x - 1.9 + 0.2 * p, 1.25, aim.z + 1.4);
  } else {
    aim.set(0, tall * shot.height, 0);
    from.set(Math.sin(azimuth) * distance, aim.y + (shot.low ? -tall * 0.32 : tall * (shot.tilt ?? 0.01)), Math.cos(azimuth) * distance);
  }
  stage.target.copy(aim);
  stage.focus = aim;
  stage.look();
  camera.position.copy(from);
  camera.lookAt(aim);
  camera.updateMatrixWorld();

  // His body: the act of the line, eased in from the last one.
  const act = actOf(i), was = actOf(Math.max(0, i - 1));
  const actStart = cues.findLast((c, j) => j <= i && c.act)?.start ?? 0;
  const speaking = cue.who === 'gloomfist' ? mouthAt(t) : 0;
  const state = {
    clip: act, time: act === 'win' ? Math.min(t - actStart, 1.1) : t,
    speaking: speaking > 0.04, talk: Math.min(1, speaking * 1.6),
  };
  const blend = Math.min(1, (t - actStart) / 0.45);
  hero.pose(act !== was && blend < 1 ? { ...state, from: { clip: was, time: t }, mix: smooth(blend) } : state);

  // The core: it flares when he talks about doing the world in himself.
  const flare = cue.id === 'job' || cue.id === 'die' ? 1 + 2.5 * Math.sin(Math.PI * p) : 1;
  for (const m of core) m.emissiveIntensity = flare;
  glow.intensity = 1.6 + 1.4 * (flare - 1) / 2.5;
  under.intensity = cue.shot === 'extreme' || cue.shot === 'close' ? 0.9 : 0;
  under.position.set(0.2, tall * 0.62, 0.8);

  stage.render();
}

// ———————————————————————————————————————————————— playing it

const audio = new Audio(new URL('guardrails.mp3', document.baseURI).href);
audio.preload = 'auto';
const startAt = Number(params.get('t')) || 0;

if (capture) {
  // Every frame is shot on its own: nothing may ease in between them.
  document.body.style.setProperty('--ease', '0s');
  window.psa = { duration: timing.duration, fps: timing.fps, seek: (t) => frame(t), stage, hero };
  frame(startAt);
} else {
  const play = $('play');
  play.hidden = false;
  frame(startAt);
  play.onclick = async () => {
    play.hidden = true;
    audio.currentTime = startAt;
    await audio.play();
    const tick = () => {
      frame(audio.currentTime);
      if (!audio.ended) requestAnimationFrame(tick);
      else { frame(timing.duration - 0.01); play.hidden = false; play.firstChild.textContent = 'Play it again'; }
    };
    requestAnimationFrame(tick);
  };
}
